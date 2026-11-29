import { useRouter } from 'expo-router';
import { useMemo, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { NewAccountSheet } from '@/components/forms';
import { Screen } from '@/components/screen';
import { AppSymbol } from '@/components/symbol';
import { Avatar, BalanceRing, EmptyState, SectionHeader } from '@/components/ui';
import { api } from '@/lib/api';
import { useI18n, formatMoney } from '@/lib/i18n';
import { useAsyncData, useParents, useStudents } from '@/lib/hooks';
import { Balance } from '@/lib/types';
import { useTheme } from '@/hooks/use-theme';
import { GlassSurface } from '@/theme/glass';
import { Radius, Spacing, font } from '@/theme/tokens';

export default function StudentsScreen() {
  const { t, locale } = useI18n();
  const colors = useTheme();
  const router = useRouter();

  const students = useStudents();
  const parents = useParents();
  const [createOpen, setCreateOpen] = useState(false);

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

  const reloadAll = () => {
    void students.reload();
    void balances.reload();
    void parents.reload();
  };

  const sorted = useMemo(() => {
    return [...(students.data ?? [])].sort((a, b) => {
      const ra = balances.data?.[a.id]?.remaining ?? 999;
      const rb = balances.data?.[b.id]?.remaining ?? 999;
      return ra - rb;
    });
  }, [students.data, balances.data]);

  return (
    <Screen
      title={t('students.title')}
      subtitle={`${students.data?.length ?? 0}`}
      right={
        <Pressable
          onPress={() => setCreateOpen(true)}
          hitSlop={8}
          style={({ pressed }) => (pressed ? { opacity: 0.6 } : null)}
        >
          <Text style={[font('headline'), { color: colors.accent }]}>+</Text>
        </Pressable>
      }
      refreshing={students.loading}
      onRefresh={reloadAll}
    >
      <SectionHeader title={t('home.students')} />
      {sorted.length === 0 ? (
        <EmptyState
          icon="users"
          title={t('students.empty')}
          action={
            <Pressable onPress={() => setCreateOpen(true)}>
              <Text style={[font('footnote'), { color: colors.accent, fontWeight: '600' }]}>
                {t('home.addStudent')}
              </Text>
            </Pressable>
          }
        />
      ) : (
        sorted.map((student) => {
          const balance = balances.data?.[student.id];
          const low = balance ? balance.remaining <= balance.threshold : false;
          return (
            <Pressable
              key={student.id}
              onPress={() => router.push(`/students/${student.id}`)}
              style={({ pressed }) => (pressed ? { opacity: 0.65 } : null)}
            >
              <GlassSurface radius={Radius.large} style={styles.row}>
                <Avatar name={student.full_name} size={44} />
                <View style={styles.info}>
                  <Text style={[font('headline'), { color: colors.label }]} numberOfLines={1}>
                    {student.full_name}
                  </Text>
                  <Text style={[font('footnote'), { color: colors.secondaryLabel }]} numberOfLines={1}>
                    {student.email}
                  </Text>
                  {balance ? (
                    <Text
                      style={[
                        font('caption1'),
                        { color: low ? colors.orange : colors.tertiaryLabel },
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
                {balance ? <BalanceRing remaining={balance.remaining} threshold={balance.threshold} size={54} /> : null}
              </GlassSurface>
            </Pressable>
          );
        })
      )}

      <SectionHeader title={t('students.newParent')} />
      {(parents.data ?? []).length === 0 ? (
        <GlassSurface radius={Radius.large} padded>
          <Text style={[font('footnote'), { color: colors.secondaryLabel }]}>{t('students.parentEmpty')}</Text>
        </GlassSurface>
      ) : (
        (parents.data ?? []).map((parent) => (
          <GlassSurface key={parent.id} radius={Radius.large} style={styles.row}>
            <Avatar name={parent.full_name} size={40} />
            <View style={styles.info}>
              <Text style={[font('headline'), { color: colors.label }]} numberOfLines={1}>
                {parent.full_name}
              </Text>
              <Text style={[font('footnote'), { color: colors.secondaryLabel }]} numberOfLines={1}>
                {parent.email}
              </Text>
            </View>
            <AppSymbol name="chevronRight" size={16} color={colors.tertiaryLabel} weight="semibold" />
          </GlassSurface>
        ))
      )}

      <NewAccountSheet
        visible={createOpen}
        onClose={() => setCreateOpen(false)}
        parents={parents.data ?? []}
        onCreated={reloadAll}
      />
    </Screen>
  );
}

const styles = StyleSheet.create({
  row: { padding: Spacing.lg, flexDirection: 'row', alignItems: 'center', gap: Spacing.md },
  info: { flex: 1, gap: 2 },
});
