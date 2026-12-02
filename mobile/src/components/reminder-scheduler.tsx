/**
 * Keeps the daily reminders scheduled on iOS.
 *
 * Android receives them as remote pushes. iOS on the free sideload route
 * cannot receive one (a free Apple ID has no push entitlement), so they are
 * scheduled as local notifications instead — see `lib/local-reminder.ts`.
 *
 * The reminders are refreshed every time the app comes to the foreground, so
 * the wording always matches the homework that is actually outstanding.
 */

import { useCallback, useEffect } from 'react';
import { AppState, Platform } from 'react-native';

import { api } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { useI18n } from '@/lib/i18n';
import type { Translate } from '@/lib/i18n';
import {
  HOMEWORK_REMINDER_HOUR,
  HOMEWORK_REMINDER_IDENTIFIER,
  PAYMENT_REMINDER_HOUR,
  PAYMENT_REMINDER_IDENTIFIER,
  PAYMENT_REMINDER_MINUTE,
  cancelLocalReminder,
  ensureNotificationPermission,
  pendingHomework,
  scheduleLocalReminder,
} from '@/lib/local-reminder';
import { loadChildren } from '@/lib/hooks';

export function ReminderScheduler() {
  const { user } = useAuth();
  const { t } = useI18n();

  const refresh = useCallback(async () => {
    if (Platform.OS !== 'ios' || !user) return;

    try {
      if (user.role === 'student') {
        await refreshHomeworkReminder(t);
      } else if (user.role === 'parent') {
        await refreshPaymentReminder(user.id, t);
      }
    } catch {
      // Offline — the next foreground tries again.
    }
  }, [user, t]);

  useEffect(() => {
    void refresh();
    const subscription = AppState.addEventListener('change', (state) => {
      if (state === 'active') void refresh();
    });
    return () => subscription.remove();
  }, [refresh]);

  return null;
}

/** The server's 19:00 job: one reminder per homework still to be sent. */
async function refreshHomeworkReminder(t: Translate) {
  const { homework } = await api.listHomework({ scope: 'mine' });
  const pending = pendingHomework(homework);

  if (pending.length === 0) {
    await cancelLocalReminder(HOMEWORK_REMINDER_IDENTIFIER);
    return;
  }
  if (!(await ensureNotificationPermission())) return;

  const rejected = pending.some((h) => h.status === 'rejected');
  await scheduleLocalReminder({
    identifier: HOMEWORK_REMINDER_IDENTIFIER,
    title: t(rejected ? 'reminder.homeworkRejectedTitle' : 'reminder.homeworkTitle'),
    body: t(rejected ? 'reminder.homeworkRejectedBody' : 'reminder.homeworkBody', {
      title: pending[0].title,
    }),
    hour: HOMEWORK_REMINDER_HOUR,
    minute: 0,
  });
}

/** The server's 19:05 job: warn a parent whose child is running low. */
async function refreshPaymentReminder(parentId: number, t: Translate) {
  const children = await loadChildren(parentId);
  const low: number[] = [];

  for (const child of children) {
    const balance = await api.balance(child.id).then((r) => r.balance).catch(() => null);
    if (balance && balance.remaining > 0 && balance.remaining <= balance.threshold) {
      low.push(balance.remaining);
    }
  }

  if (low.length === 0) {
    await cancelLocalReminder(PAYMENT_REMINDER_IDENTIFIER);
    return;
  }
  if (!(await ensureNotificationPermission())) return;

  const count = low.reduce((sum, remaining) => sum + remaining, 0);
  await scheduleLocalReminder({
    identifier: PAYMENT_REMINDER_IDENTIFIER,
    title: t('reminder.paymentTitle'),
    body: t('payment.dueSoon', { count }),
    hour: PAYMENT_REMINDER_HOUR,
    minute: PAYMENT_REMINDER_MINUTE,
  });
}
