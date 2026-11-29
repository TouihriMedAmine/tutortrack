import { useRouter } from 'expo-router';
import { useMemo, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { SessionCard } from '@/components/cards';
import { NewSessionSheet } from '@/components/forms';
import { Button, Chip } from '@/components/button';
import { Screen } from '@/components/screen';
import { EmptyState, Sheet } from '@/components/ui';
import { useAuth } from '@/lib/auth';
import { useI18n, formatDateTime } from '@/lib/i18n';
import { useSessions, useStudents } from '@/lib/hooks';
import { api } from '@/lib/api';
import { Session } from '@/lib/types';
import { useTheme } from '@/hooks/use-theme';
import { Radius, Spacing, font } from '@/theme/tokens';

type Filter = 'all' | 'upcoming' | 'past';

export default function SessionsScreen() {
  const { user } = useAuth();
  const { t, locale } = useI18n();
  const colors = useTheme();

  const isModerator = user?.role === 'moderator';
  const students = useStudents();
  const sessions = useSessions(isModerator ? {} : { mine: true });
  const [filter, setFilter] = useState<Filter>('all');
  const [createOpen, setCreateOpen] = useState(false);
  const [selected, setSelected] = useState<Session | null>(null);

  const list = useMemo(() => {
    const all = sessions.data ?? [];
    const now = Date.now();
    if (filter === 'upcoming') {
      return all
        .filter((s) => s.status === 'planned' && +new Date(s.scheduled_at) >= now)
        .sort((a, b) => +new Date(a.scheduled_at) - +new Date(b.scheduled_at));
    }
    if (filter === 'past') {
      return all
        .filter((s) => s.status !== 'planned' || +new Date(s.scheduled_at) < now)
        .sort((a, b) => +new Date(b.scheduled_at) - +new Date(a.scheduled_at));
    }
    return [...all].sort((a, b) => +new Date(b.scheduled_at) - +new Date(a.scheduled_at));
  }, [sessions.data, filter]);

  const studentName = (studentId: number) =>
    students.data?.find((s) => s.id === studentId)?.full_name ?? `#${studentId}`;

  const update = async (patch: Record<string, unknown>) => {
    if (!selected) return;
    try {
      await api.updateSession(selected.id, patch);
      await sessions.reload();
      setSelected(null);
    } catch {
      // keep the sheet open; the user can retry
    }
  };

  return (
    <Screen
      title={t('sessions.title')}
      subtitle={isModerator ? `${sessions.data?.length ?? 0}` : undefined}
      right={
        isModerator ? (
          <Pressable
            onPress={() => setCreateOpen(true)}
            hitSlop={8}
            style={({ pressed }) => (pressed ? { opacity: 0.6 } : null)}
          >
            <Text style={[font('headline'), { color: colors.accent }]}>+</Text>
          </Pressable>
        ) : undefined
      }
      refreshing={sessions.loading}
      onRefresh={() => void sessions.reload()}
    >
      <View style={styles.filters}>
        <Chip label={t('common.all')} selected={filter === 'all'} onPress={() => setFilter('all')} />
        <Chip label={t('sessions.upcoming')} selected={filter === 'upcoming'} onPress={() => setFilter('upcoming')} />
        <Chip label={t('sessions.past')} selected={filter === 'past'} onPress={() => setFilter('past')} />
      </View>

      {list.length === 0 ? (
        <EmptyState icon="calendar" title={t('sessions.empty')} />
      ) : (
        list.map((session) => (
          <SessionCard
            key={session.id}
            session={session}
            studentName={isModerator ? studentName(session.student_id) : null}
            onPress={isModerator ? () => setSelected(session) : undefined}
          />
        ))
      )}

      {isModerator ? (
        <>
          <NewSessionSheet
            visible={createOpen}
            onClose={() => setCreateOpen(false)}
            students={students.data ?? []}
            onCreated={() => void sessions.reload()}
          />
          <Sheet
            visible={selected !== null}
            onClose={() => setSelected(null)}
            title={selected?.subject ?? ''}
            footer={
              <View style={styles.actions}>
                <Button label={t('sessions.markDone')} icon="check" onPress={() => update({ status: 'done' })} />
                <Button
                  label={t('sessions.markCancelled')}
                  tone="destructive"
                  onPress={() => update({ status: 'cancelled' })}
                />
              </View>
            }
          >
            {selected ? (
              <View style={styles.detail}>
                <DetailLine label={t('sessions.date')} value={formatDateTime(selected.scheduled_at, locale)} />
                <DetailLine
                  label={t('sessions.duration')}
                  value={`${selected.duration_min} ${t('common.minutes')}`}
                />
                <DetailLine label={t('sessions.selectStudent')} value={studentName(selected.student_id)} />
                <DetailLine label={t('sessions.status')} value={t(`sessions.${selected.status}` as never)} />
              </View>
            ) : null}
          </Sheet>
        </>
      ) : null}
    </Screen>
  );
}

function DetailLine({ label, value }: { label: string; value: string }) {
  const colors = useTheme();
  return (
    <View style={styles.detailLine}>
      <Text style={[font('footnote'), { color: colors.secondaryLabel }]}>{label}</Text>
      <Text style={[font('body'), { color: colors.label, flex: 1, textAlign: 'right' }]}>{value}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  filters: { flexDirection: 'row', gap: Spacing.sm },
  actions: { gap: Spacing.sm },
  detail: { gap: Spacing.md },
  detailLine: { flexDirection: 'row', alignItems: 'center', gap: Spacing.md },
});
