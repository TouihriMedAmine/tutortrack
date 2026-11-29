import { useLocalSearchParams, useRouter } from 'expo-router';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { HomeworkCard, SessionCard } from '@/components/cards';
import { NewHomeworkSheet, NewSessionSheet, PaymentSheet } from '@/components/forms';
import { Screen } from '@/components/screen';
import { AppSymbol } from '@/components/symbol';
import { Avatar, BalanceRing, EmptyState, SectionHeader, StatTile } from '@/components/ui';
import { api } from '@/lib/api';
import { useI18n, formatDateTime, formatMoney } from '@/lib/i18n';
import { Balance, Homework, Payment, Session, User } from '@/lib/types';
import { useTheme } from '@/hooks/use-theme';
import { GlassSurface } from '@/theme/glass';
import { Radius, Spacing, font } from '@/theme/tokens';

export default function StudentDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const studentId = Number(id);
  const { t, locale } = useI18n();
  const colors = useTheme();
  const router = useRouter();

  const [student, setStudent] = useState<User | null>(null);
  const [balance, setBalance] = useState<Balance | null>(null);
  const [sessions, setSessions] = useState<Session[]>([]);
  const [payments, setPayments] = useState<Payment[]>([]);
  const [homework, setHomework] = useState<Homework[]>([]);
  const [loading, setLoading] = useState(true);

  const [sessionSheet, setSessionSheet] = useState(false);
  const [homeworkSheet, setHomeworkSheet] = useState(false);
  const [paymentSheet, setPaymentSheet] = useState(false);

  const load = useCallback(async () => {
    try {
      const [userResult, balanceResult, sessionResult, paymentResult, homeworkResult] = await Promise.all([
        api.getUser(studentId),
        api.balance(studentId),
        api.listSessions({ student_id: studentId }),
        api.listPayments(studentId),
        api.listHomework({ student_id: studentId }),
      ]);
      setStudent(userResult.user);
      setBalance(balanceResult.balance);
      setSessions(sessionResult.sessions);
      setPayments(paymentResult.payments);
      setHomework(homeworkResult.homework);
    } catch {
      // keep whatever we have
    } finally {
      setLoading(false);
    }
  }, [studentId]);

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

  if (!student) {
    return (
      <Screen title={t('students.title')}>
        <Text style={[font('body'), { color: colors.secondaryLabel }]}>
          {loading ? t('common.loading') : t('error.notFound')}
        </Text>
      </Screen>
    );
  }

  const singleStudent = { id: student.id, full_name: student.full_name, role: 'student' as const, email: student.email, phone: null, locale: student.locale, push_token: null, created_at: student.created_at };

  return (
    <Screen
      title={student.full_name}
      subtitle={student.email}
      refreshing={loading}
      onRefresh={load}
    >
      <GlassSurface radius={Radius.card} padded>
        <View style={styles.identity}>
          <Avatar name={student.full_name} size={56} />
          <View style={styles.identityText}>
            <Text style={[font('headline'), { color: colors.label }]} numberOfLines={1}>
              {student.full_name}
            </Text>
            {student.phone ? (
              <Text style={[font('footnote'), { color: colors.secondaryLabel }]}>{student.phone}</Text>
            ) : null}
            <Text style={[font('caption1'), { color: colors.tertiaryLabel }]}>
              {student.parent_ids?.length
                ? `${student.parent_ids.length} ${t('students.linkParent').toLowerCase()}`
                : t('students.noParent')}
            </Text>
          </View>
          {balance ? <BalanceRing remaining={balance.remaining} threshold={balance.threshold} size={72} /> : null}
        </View>
      </GlassSurface>

      <View style={styles.tiles}>
        <StatTile
          icon="calendar"
          value={sessions.length}
          label={t('tabs.sessions')}
          tone="accent"
        />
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

      <View style={styles.actions}>
        <ActionButton icon="calendar" label={t('home.addSession')} onPress={() => setSessionSheet(true)} />
        <ActionButton icon="book" label={t('home.assignHomework')} onPress={() => setHomeworkSheet(true)} />
        <ActionButton icon="creditCard" label={t('home.logPayment')} onPress={() => setPaymentSheet(true)} />
      </View>

      <SectionHeader title={t('sessions.upcoming')} />
      {upcoming.length === 0 ? (
        <EmptyState icon="calendar" title={t('sessions.empty')} />
      ) : (
        upcoming.map((session) => (
          <SessionCard key={session.id} session={session} onPress={() => router.push('/(tabs)/sessions')} />
        ))
      )}

      <SectionHeader title={t('payment.title')} />
      {payments.length === 0 ? (
        <GlassSurface radius={Radius.large} padded>
          <Text style={[font('footnote'), { color: colors.secondaryLabel }]}>{t('payment.none')}</Text>
        </GlassSurface>
      ) : (
        payments.map((payment) => (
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

      <NewSessionSheet
        visible={sessionSheet}
        onClose={() => setSessionSheet(false)}
        students={[singleStudent]}
        defaultStudentId={student.id}
        onCreated={load}
      />
      <NewHomeworkSheet
        visible={homeworkSheet}
        onClose={() => setHomeworkSheet(false)}
        students={[singleStudent]}
        defaultStudentId={student.id}
        onCreated={load}
      />
      <PaymentSheet
        visible={paymentSheet}
        onClose={() => setPaymentSheet(false)}
        studentId={student.id}
        studentName={student.full_name}
        onCreated={load}
      />
    </Screen>
  );
}

function ActionButton({
  icon,
  label,
  onPress,
}: {
  icon: 'calendar' | 'book' | 'creditCard';
  label: string;
  onPress: () => void;
}) {
  const colors = useTheme();
  return (
    <Pressable
      onPress={onPress}
      style={({ pressed }) => [styles.actionButton, pressed ? { opacity: 0.6 } : null]}
    >
      <GlassSurface radius={Radius.medium} style={styles.actionInner}>
        <AppSymbol name={icon} size={17} color={colors.accent} weight="semibold" />
        <Text style={[font('caption1'), { color: colors.label }]} numberOfLines={1}>
          {label}
        </Text>
      </GlassSurface>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  identity: { flexDirection: 'row', alignItems: 'center', gap: Spacing.lg },
  identityText: { flex: 1, gap: 2 },
  tiles: { flexDirection: 'row', gap: Spacing.md },
  actions: { flexDirection: 'row', gap: Spacing.sm },
  actionButton: { flex: 1 },
  actionInner: { padding: Spacing.md, alignItems: 'center', gap: Spacing.xs },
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
