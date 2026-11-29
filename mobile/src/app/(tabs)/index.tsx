import { useRouter } from 'expo-router';
import { useMemo, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { HomeworkCard, SessionCard } from '@/components/cards';
import { NewAccountSheet, NewHomeworkSheet, NewSessionSheet, PaymentSheet } from '@/components/forms';
import { Screen } from '@/components/screen';
import { AppSymbol } from '@/components/symbol';
import { BalanceRing, EmptyState, SectionHeader, StatTile } from '@/components/ui';
import { useAuth } from '@/lib/auth';
import { useI18n, formatDateTime, formatMoney } from '@/lib/i18n';
import {
  loadChildren,
  pendingHomework,
  sessionsThisWeek,
  upcomingSessions,
  useAsyncData,
  useHomework,
  useParents,
  useSessions,
  useStudents,
} from '@/lib/hooks';
import { api } from '@/lib/api';
import { Balance, User } from '@/lib/types';
import { useTheme } from '@/hooks/use-theme';
import { GlassSurface } from '@/theme/glass';
import { Radius, Spacing, font } from '@/theme/tokens';

export default function HomeScreen() {
  const { user } = useAuth();
  if (!user) return null;

  if (user.role === 'moderator') return <ModeratorHome />;
  if (user.role === 'student') return <StudentHome />;
  return <ParentHome />;
}

/* ========================================================================== */
/* Moderator                                                                  */
/* ========================================================================== */

function ModeratorHome() {
  const { user } = useAuth();
  const { t, locale } = useI18n();
  const colors = useTheme();
  const router = useRouter();

  const students = useStudents();
  const parents = useParents();
  const sessions = useSessions();
  const homework = useHomework();

  const balances = useAsyncData<Record<number, Balance>>(async () => {
    const entries = await Promise.all(
      (students.data ?? []).map(async (student) => {
        try {
          const { balance } = await api.balance(student.id);
          return [student.id, balance] as const;
        } catch {
          return [student.id, null] as const;
        }
      }),
    );
    return Object.fromEntries(entries.filter(([, value]) => value !== null)) as Record<number, Balance>;
  }, [students.data]);

  const [sessionSheet, setSessionSheet] = useState(false);
  const [homeworkSheet, setHomeworkSheet] = useState(false);
  const [accountSheet, setAccountSheet] = useState(false);
  const [paymentTarget, setPaymentTarget] = useState<User | null>(null);

  const toReview = useMemo(
    () => (homework.data ?? []).filter((h) => h.status === 'submitted'),
    [homework.data],
  );
  const lowBalance = useMemo(
    () =>
      (students.data ?? []).filter((student) => {
        const balance = balances.data?.[student.id];
        return balance && balance.remaining <= balance.threshold;
      }),
    [students.data, balances.data],
  );

  const reloadAll = () => {
    void students.reload();
    void balances.reload();
    void sessions.reload();
    void homework.reload();
  };

  return (
    <Screen
      title={t('home.greeting', { name: user?.full_name.split(' ')[0] ?? '' })}
      subtitle={t('app.tagline')}
      refreshing={students.loading}
      onRefresh={reloadAll}
    >
      <View style={styles.tileRow}>
        <StatTile
          icon="users"
          value={students.data?.length ?? 0}
          label={t('home.students')}
          onPress={() => router.push('/students')}
        />
        <StatTile
          icon="calendar"
          value={sessionsThisWeek(sessions.data ?? []).length}
          label={t('home.sessionsThisWeek')}
          tone="accent"
        />
        <StatTile
          icon="checkCircle"
          value={toReview.length}
          label={t('home.reviewNeeded')}
          tone={toReview.length > 0 ? 'orange' : 'neutral'}
          onPress={() => router.push('/(tabs)/homework')}
        />
      </View>

      <SectionHeader title={t('home.quickActions')} />
      <View style={styles.actionGrid}>
        <ActionTile icon="personAdd" label={t('home.addStudent')} onPress={() => setAccountSheet(true)} />
        <ActionTile icon="calendar" label={t('home.addSession')} onPress={() => setSessionSheet(true)} />
        <ActionTile icon="book" label={t('home.assignHomework')} onPress={() => setHomeworkSheet(true)} />
        <ActionTile
          icon="creditCard"
          label={t('home.logPayment')}
          onPress={() => setPaymentTarget(students.data?.[0] ?? null)}
        />
      </View>

      {lowBalance.length > 0 ? (
        <>
          <SectionHeader title={t('home.lowBalance')} />
          {lowBalance.map((student) => (
            <Pressable
              key={student.id}
              onPress={() => router.push(`/students/${student.id}`)}
              style={({ pressed }) => (pressed ? { opacity: 0.65 } : null)}
            >
              <LowBalanceRow
                student={student}
                balance={balances.data?.[student.id]}
                onPay={() => setPaymentTarget(student)}
              />
            </Pressable>
          ))}
        </>
      ) : null}

      {toReview.length > 0 ? (
        <>
          <SectionHeader title={t('home.reviewNeeded')} action={t('home.seeAll')} onAction={() => router.push('/(tabs)/homework')} />
          {toReview.slice(0, 3).map((hw) => (
            <HomeworkCard
              key={hw.id}
              homework={hw}
              studentName={students.data?.find((s) => s.id === hw.student_id)?.full_name ?? null}
              onPress={() => router.push(`/homework/${hw.id}`)}
            />
          ))}
        </>
      ) : null}

      <SectionHeader title={t('sessions.upcoming')} action={t('home.seeAll')} onAction={() => router.push('/(tabs)/sessions')} />
      {upcomingSessions(sessions.data ?? []).length === 0 ? (
        <GlassSurface radius={Radius.large} padded>
          <Text style={[font('footnote'), { color: colors.secondaryLabel }]}>{t('sessions.empty')}</Text>
        </GlassSurface>
      ) : (
        upcomingSessions(sessions.data ?? [])
          .slice(0, 3)
          .map((session) => (
            <SessionCard
              key={session.id}
              session={session}
              studentName={students.data?.find((s) => s.id === session.student_id)?.full_name ?? null}
              onPress={() => router.push('/(tabs)/sessions')}
            />
          ))
      )}

      <NewSessionSheet
        visible={sessionSheet}
        onClose={() => setSessionSheet(false)}
        students={students.data ?? []}
        onCreated={reloadAll}
      />
      <NewHomeworkSheet
        visible={homeworkSheet}
        onClose={() => setHomeworkSheet(false)}
        students={students.data ?? []}
        onCreated={reloadAll}
      />
      <NewAccountSheet
        visible={accountSheet}
        onClose={() => setAccountSheet(false)}
        parents={parents.data ?? []}
        onCreated={reloadAll}
      />
      <PaymentSheet
        visible={paymentTarget !== null}
        onClose={() => setPaymentTarget(null)}
        studentId={paymentTarget?.id ?? null}
        studentName={paymentTarget?.full_name}
        onCreated={reloadAll}
      />
    </Screen>
  );
}

function ActionTile({
  icon,
  label,
  onPress,
}: {
  icon: 'personAdd' | 'calendar' | 'book' | 'creditCard';
  label: string;
  onPress: () => void;
}) {
  const colors = useTheme();
  return (
    <Pressable style={({ pressed }) => [styles.action, pressed ? { opacity: 0.6 } : null]} onPress={onPress}>
      <GlassSurface radius={Radius.large} style={styles.actionInner}>
        <View style={[styles.actionIcon, { backgroundColor: colors.accentMuted }]}>
          <AppSymbol name={icon} size={19} color={colors.accent} weight="semibold" />
        </View>
        <Text style={[font('caption1'), { color: colors.label }]} numberOfLines={2}>
          {label}
        </Text>
      </GlassSurface>
    </Pressable>
  );
}

function LowBalanceRow({
  student,
  balance,
  onPay,
}: {
  student: User;
  balance?: Balance;
  onPay: () => void;
}) {
  const colors = useTheme();
  const { t } = useI18n();

  return (
    <GlassSurface radius={Radius.large} style={styles.lowRow}>
      <View style={styles.lowLeft}>
        <Text style={[font('headline'), { color: colors.label }]} numberOfLines={1}>
          {student.full_name}
        </Text>
        <Text style={[font('footnote'), { color: colors.orange }]} numberOfLines={1}>
          {t('payment.dueSoon', { count: balance?.remaining ?? 0 })}
        </Text>
      </View>
      <Pressable
        onPress={onPay}
        hitSlop={8}
        style={({ pressed }) => [
          styles.payButton,
          { backgroundColor: colors.accentMuted, opacity: pressed ? 0.6 : 1 },
        ]}
      >
        <Text style={[font('footnote'), { color: colors.accent, fontWeight: '600' }]}>{t('students.topUp')}</Text>
      </Pressable>
    </GlassSurface>
  );
}

/* ========================================================================== */
/* Student                                                                    */
/* ========================================================================== */

function StudentHome() {
  const { user } = useAuth();
  const { t, locale } = useI18n();
  const colors = useTheme();
  const router = useRouter();

  const sessions = useSessions({ mine: true });
  const homework = useHomework({ scope: 'mine' });

  const next = upcomingSessions(sessions.data ?? [])[0];
  const todo = pendingHomework(homework.data ?? []);

  const reloadAll = () => {
    void sessions.reload();
    void homework.reload();
  };

  return (
    <Screen
      title={t('home.greeting', { name: user?.full_name.split(' ')[0] ?? '' })}
      subtitle={t('app.tagline')}
      refreshing={sessions.loading}
      onRefresh={reloadAll}
    >
      <SectionHeader title={t('home.nextSession')} />
      {next ? (
        <SessionCard session={next} onPress={() => router.push('/(tabs)/sessions')} />
      ) : (
        <GlassSurface radius={Radius.large} padded>
          <Text style={[font('footnote'), { color: colors.secondaryLabel }]}>{t('home.noNextSession')}</Text>
        </GlassSurface>
      )}

      <SectionHeader
        title={t('home.pendingHomework')}
        action={t('home.seeAll')}
        onAction={() => router.push('/(tabs)/homework')}
      />
      {todo.length === 0 ? (
        <GlassSurface radius={Radius.large} padded style={styles.caughtUp}>
          <AppSymbol name="checkCircle" size={26} color={colors.green} weight="semibold" />
          <Text style={[font('headline'), { color: colors.label }]}>{t('home.allCaughtUp')}</Text>
        </GlassSurface>
      ) : (
        todo.map((hw) => (
          <HomeworkCard
            key={hw.id}
            homework={hw}
            onPress={() => router.push(`/homework/${hw.id}`)}
            action={
              <Pressable
                onPress={() => router.push(`/homework/${hw.id}`)}
                style={({ pressed }) => [
                  styles.inlineAction,
                  { backgroundColor: colors.accent, opacity: pressed ? 0.7 : 1 },
                ]}
              >
                <Text style={[font('footnote'), { color: '#FFFFFF', fontWeight: '600' }]}>
                  {hw.status === 'rejected' ? t('homework.resubmit') : t('homework.submit')}
                </Text>
              </Pressable>
            }
          />
        ))
      )}
    </Screen>
  );
}

/* ========================================================================== */
/* Parent                                                                     */
/* ========================================================================== */

function ParentHome() {
  const { user } = useAuth();
  const { t, locale } = useI18n();
  const colors = useTheme();
  const router = useRouter();

  const children = useAsyncData<User[]>(async () => loadChildren(user!.id), [user?.id]);
  const balances = useAsyncData<Record<number, Balance>>(
    async () => {
      const entries = await Promise.all(
        (children.data ?? []).map(async (child) => {
          try {
            const { balance } = await api.balance(child.id);
            return [child.id, balance] as const;
          } catch {
            return [child.id, null] as const;
          }
        }),
      );
      return Object.fromEntries(entries.filter(([, value]) => value !== null)) as Record<number, Balance>;
    },
    [children.data],
  );

  const homework = useHomework({ scope: 'mine' });
  const sessions = useSessions({ mine: true });

  const reloadAll = () => {
    void children.reload();
    void balances.reload();
    void homework.reload();
    void sessions.reload();
  };

  return (
    <Screen
      title={t('home.greeting', { name: user?.full_name.split(' ')[0] ?? '' })}
      subtitle={t('app.tagline')}
      refreshing={children.loading}
      onRefresh={reloadAll}
    >
      <SectionHeader title={t('home.myChildren')} />
      {(children.data ?? []).length === 0 ? (
        <GlassSurface radius={Radius.large} padded>
          <Text style={[font('footnote'), { color: colors.secondaryLabel }]}>{t('students.parentEmpty')}</Text>
        </GlassSurface>
      ) : (
        (children.data ?? []).map((child) => {
          const balance = balances.data?.[child.id];
          const childSessions = (sessions.data ?? []).filter((s) => s.student_id === child.id);
          const next = upcomingSessions(childSessions)[0];
          const todo = pendingHomework(homework.data ?? []).filter((h) => h.student_id === child.id);

          return (
            <Pressable
              key={child.id}
              onPress={() => router.push(`/child/${child.id}`)}
              style={({ pressed }) => (pressed ? { opacity: 0.65 } : null)}
            >
              <GlassSurface radius={Radius.large} style={styles.childCard}>
                <View style={styles.childHeader}>
                  <View style={styles.childInfo}>
                    <Text style={[font('title3'), { color: colors.label }]} numberOfLines={1}>
                      {child.full_name}
                    </Text>
                    <Text style={[font('footnote'), { color: colors.secondaryLabel }]} numberOfLines={1}>
                      {next
                        ? `${formatDateTime(next.scheduled_at, locale)} · ${next.subject}`
                        : t('home.noNextSession')}
                    </Text>
                    {balance ? (
                      <Text
                        style={[
                          font('caption1'),
                          { color: balance.remaining <= balance.threshold ? colors.orange : colors.secondaryLabel },
                        ]}
                      >
                        {balance.remaining === 1
                          ? t('sessionsLeftOne')
                          : t('sessionsLeft', { count: balance.remaining })}
                        {' · '}
                        {formatMoney(balance.amount_cents_paid, locale)}
                      </Text>
                    ) : null}
                  </View>
                  {balance ? (
                    <BalanceRing remaining={balance.remaining} threshold={balance.threshold} size={64} />
                  ) : null}
                </View>
                {todo.length > 0 ? (
                  <View style={[styles.childBadge, { backgroundColor: colors.orangeMuted }]}>
                    <AppSymbol name="book" size={14} color={colors.orange} weight="semibold" />
                    <Text style={[font('caption1'), { color: colors.orange, fontWeight: '600' }]}>
                      {t('home.pendingHomework')} · {todo.length}
                    </Text>
                  </View>
                ) : null}
              </GlassSurface>
            </Pressable>
          );
        })
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  tileRow: { flexDirection: 'row', gap: Spacing.md },
  actionGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.md },
  action: { width: '47%', flexGrow: 1 },
  actionInner: { padding: Spacing.md, gap: Spacing.sm, alignItems: 'flex-start' },
  actionIcon: {
    width: 34,
    height: 34,
    borderRadius: Radius.small + 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  lowRow: { padding: Spacing.lg, flexDirection: 'row', alignItems: 'center', gap: Spacing.md },
  lowLeft: { flex: 1, gap: 2 },
  payButton: { paddingHorizontal: Spacing.md, paddingVertical: Spacing.sm, borderRadius: Radius.capsule },
  caughtUp: { alignItems: 'center', gap: Spacing.sm },
  inlineAction: {
    alignSelf: 'flex-start',
    paddingHorizontal: Spacing.lg,
    paddingVertical: Spacing.sm,
    borderRadius: Radius.capsule,
  },
  childCard: { padding: Spacing.lg, gap: Spacing.md },
  childHeader: { flexDirection: 'row', alignItems: 'center', gap: Spacing.md },
  childInfo: { flex: 1, gap: 3 },
  childBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.xs,
    alignSelf: 'flex-start',
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.xs,
    borderRadius: Radius.capsule,
  },
});
