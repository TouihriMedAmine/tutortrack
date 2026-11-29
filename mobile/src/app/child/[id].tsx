import { useLocalSearchParams, useRouter } from 'expo-router';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { HomeworkCard, SessionCard } from '@/components/cards';
import { Screen } from '@/components/screen';
import { AppSymbol } from '@/components/symbol';
import { Avatar, BalanceRing, EmptyState, SectionHeader, StatTile } from '@/components/ui';
import { api } from '@/lib/api';
import { useI18n, formatDateTime, formatMoney } from '@/lib/i18n';
import { Balance, Homework, Payment, Session, User } from '@/lib/types';
import { useTheme } from '@/hooks/use-theme';
import { GlassSurface } from '@/theme/glass';
import { Radius, Spacing, font } from '@/theme/tokens';

export default function ChildDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const childId = Number(id);
  const { t, locale } = useI18n();
  const colors = useTheme();
  const router = useRouter();

  const [child, setChild] = useState<User | null>(null);
  const [balance, setBalance] = useState<Balance | null>(null);
  const [sessions, setSessions] = useState<Session[]>([]);
  const [payments, setPayments] = useState<Payment[]>([]);
  const [homework, setHomework] = useState<Homework[]>([]);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    try {
      const [userResult, balanceResult, sessionResult, homeworkResult] = await Promise.all([
        api.getUser(childId),
        api.balance(childId),
        api.listSessions({ mine: true }),
        api.listHomework({ scope: 'mine' }),
      ]);
      setChild(userResult.user);
      setBalance(balanceResult.balance);
      setSessions(sessionResult.sessions.filter((s) => s.student_id === childId));
      setHomework(homeworkResult.homework.filter((h) => h.student_id === childId));

      try {
        const paymentResult = await api.listPayments(childId);
        setPayments(paymentResult.payments);
      } catch {
        setPayments([]);
      }
    } catch {
      // keep whatever we have
    } finally {
      setLoading(false);
    }
  }, [childId]);

  useEffect(() => {
    void load();
  }, [load]);

  const upcoming = useMemo(
    () =>
      sessions
        .filter((s) => s.status === 'planned' && +new Date(s.scheduled_at) >= Date.now())
        .sort((a, b) => +new Date(a.scheduled_at) - +new Date(b.scheduled_at)),
    [sessions],
  );

  if (!child) {
    return (
      <Screen title={t('home.myChildren')}>
        <Text style={[font('body'), { color: colors.secondaryLabel }]}>
          {loading ? t('common.loading') : t('error.notFound')}
        </Text>
      </Screen>
    );
  }

  return (
    <Screen title={child.full_name} subtitle={child.email} refreshing={loading} onRefresh={load}>
      <GlassSurface radius={Radius.card} padded>
        <View style={styles.identity}>
          <Avatar name={child.full_name} size={56} />
          <View style={styles.identityText}>
            <Text style={[font('headline'), { color: colors.label }]} numberOfLines={1}>
              {child.full_name}
            </Text>
            {balance ? (
              <Text
                style={[
                  font('footnote'),
                  { color: balance.remaining <= balance.threshold ? colors.orange : colors.secondaryLabel },
                ]}
              >
                {balance.remaining === 1
                  ? t('sessionsLeftOne')
                  : t('sessionsLeft', { count: balance.remaining })}
              </Text>
            ) : null}
            {balance && balance.remaining <= balance.threshold ? (
              <Text style={[font('caption1'), { color: colors.orange }]}>
                {t('payment.dueSoon', { count: balance.remaining })}
              </Text>
            ) : null}
          </View>
          {balance ? <BalanceRing remaining={balance.remaining} threshold={balance.threshold} size={72} /> : null}
        </View>
      </GlassSurface>

      <View style={styles.tiles}>
        <StatTile icon="calendar" value={sessions.length} label={t('tabs.sessions')} tone="accent" />
        <StatTile
          icon="book"
          value={homework.filter((h) => h.status === 'assigned').length}
          label={t('home.pendingHomework')}
          tone="orange"
        />
        <StatTile
          icon="creditCard"
          value={balance ? formatMoney(balance.amount_cents_paid, locale) : '0'}
          label={t('students.balance')}
          tone="green"
        />
      </View>

      <SectionHeader title={t('sessions.upcoming')} />
      {upcoming.length === 0 ? (
        <EmptyState icon="calendar" title={t('sessions.empty')} />
      ) : (
        upcoming.map((session) => (
          <SessionCard key={session.id} session={session} onPress={() => router.push('/(tabs)/sessions')} />
        ))
      )}

      <SectionHeader title={t('tabs.homework')} />
      {homework.length === 0 ? (
        <EmptyState icon="book" title={t('homework.empty')} />
      ) : (
        homework.map((hw) => (
          <HomeworkCard key={hw.id} homework={hw} onPress={() => router.push(`/homework/${hw.id}`)} />
        ))
      )}

      {payments.length > 0 ? (
        <>
          <SectionHeader title={t('payment.title')} />
          {payments.map((payment) => (
            <GlassSurface key={payment.id} radius={Radius.large} style={styles.paymentRow}>
              <View style={[styles.paymentIcon, { backgroundColor: colors.greenMuted }]}>
                <AppSymbol name="money" size={18} color={colors.green} weight="semibold" />
              </View>
              <View style={styles.info}>
                <Text style={[font('headline'), { color: colors.label }]}>
                  {formatMoney(payment.amount_cents, locale)}
                </Text>
                <Text style={[font('footnote'), { color: colors.secondaryLabel }]}>
                  {payment.sessions_count} {t('common.sessions')} · {formatDateTime(payment.paid_at, locale)}
                </Text>
              </View>
            </GlassSurface>
          ))}
        </>
      ) : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  identity: { flexDirection: 'row', alignItems: 'center', gap: Spacing.lg },
  identityText: { flex: 1, gap: 2 },
  tiles: { flexDirection: 'row', gap: Spacing.md },
  paymentRow: { padding: Spacing.lg, flexDirection: 'row', alignItems: 'center', gap: Spacing.md },
  paymentIcon: {
    width: 34,
    height: 34,
    borderRadius: Radius.small + 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  info: { flex: 1, gap: 2 },
});
