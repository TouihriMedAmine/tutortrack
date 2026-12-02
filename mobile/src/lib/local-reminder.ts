/**
 * The daily reminders on iOS.
 *
 * On Android the 19:00 homework reminder and the 19:05 payment warning arrive
 * as remote pushes. On iOS a **free Apple ID cannot enable the push
 * entitlement**, so no remote push ever reaches the phone — that is Apple's
 * rule for the free personal team, not a bug in the app.
 *
 * A *local* notification needs no push service at all: the OS keeps it on the
 * device and fires it at the given time, even with the app closed. So on iOS
 * the reminders are scheduled locally instead. They still need the app to have
 * been opened at least once that day, which is when the student is looking at
 * their homework anyway.
 *
 * The wording matches the server's own daily jobs, so both platforms say the
 * same thing.
 */

import * as Notifications from 'expo-notifications';
import { Platform } from 'react-native';

import type { Homework } from './types';

/** Fixed identifiers, so a new reminder replaces the previous one. */
export const HOMEWORK_REMINDER_IDENTIFIER = 'tutortrack-homework-reminder';
export const PAYMENT_REMINDER_IDENTIFIER = 'tutortrack-payment-reminder';

/** The hour the server's own jobs run at. */
export const HOMEWORK_REMINDER_HOUR = 19;
export const PAYMENT_REMINDER_HOUR = 19;
export const PAYMENT_REMINDER_MINUTE = 5;

/** The next `hour:minute` in the device's own timezone. */
export function nextReminderTime(hour: number, minute: number, now: Date = new Date()): Date {
  const fire = new Date(now.getTime());
  fire.setHours(hour, minute, 0, 0);
  if (fire.getTime() <= now.getTime()) fire.setDate(fire.getDate() + 1);
  return fire;
}

/** The homework still to be handed in — the same statuses the server uses. */
export function pendingHomework(homework: Homework[]): Homework[] {
  return homework.filter((h) => h.status === 'assigned' || h.status === 'rejected');
}

/** Removes a scheduled reminder, if any. */
export async function cancelLocalReminder(identifier: string): Promise<void> {
  if (Platform.OS !== 'ios') return;
  await Notifications.cancelScheduledNotificationAsync(identifier).catch(() => undefined);
}

/**
 * Schedules a local reminder for the next `hour:minute`. Replaces any earlier
 * reminder with the same identifier, so it is safe to call every time the app
 * comes to the foreground.
 */
export async function scheduleLocalReminder(options: {
  identifier: string;
  title: string;
  body: string;
  hour: number;
  minute: number;
}): Promise<boolean> {
  if (Platform.OS !== 'ios') return false;
  try {
    await Notifications.cancelScheduledNotificationAsync(options.identifier).catch(() => undefined);
    await Notifications.scheduleNotificationAsync({
      identifier: options.identifier,
      content: {
        title: options.title,
        body: options.body,
        sound: true,
      },
      trigger: {
        type: Notifications.SchedulableTriggerInputTypes.DATE,
        date: nextReminderTime(options.hour, options.minute),
      },
    });
    return true;
  } catch {
    // Scheduling is best effort — the in-app notification still exists.
    return false;
  }
}

/**
 * Asks for the notification permission once, if the user has not answered yet.
 * A refusal is final: iOS only shows the prompt a single time.
 */
export async function ensureNotificationPermission(): Promise<boolean> {
  if (Platform.OS !== 'ios') return false;
  const current = await Notifications.getPermissionsAsync().catch(() => null);
  const status = current?.status ?? 'undetermined';
  if (status === 'granted') return true;
  if (status === 'denied') return false;
  const requested = await Notifications.requestPermissionsAsync().catch(() => null);
  return requested?.status === 'granted';
}
