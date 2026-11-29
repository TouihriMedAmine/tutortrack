import { useRouter } from 'expo-router';
import { useMemo, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { HomeworkCard } from '@/components/cards';
import { NewHomeworkSheet } from '@/components/forms';
import { Chip } from '@/components/button';
import { Screen } from '@/components/screen';
import { EmptyState } from '@/components/ui';
import { useAuth } from '@/lib/auth';
import { useI18n } from '@/lib/i18n';
import { useHomework, useStudents } from '@/lib/hooks';
import { useTheme } from '@/hooks/use-theme';
import { Radius, Spacing, font } from '@/theme/tokens';

type Filter = 'all' | 'assigned' | 'submitted' | 'approved' | 'rejected';

export default function HomeworkScreen() {
  const { user } = useAuth();
  const { t } = useI18n();
  const colors = useTheme();
  const router = useRouter();

  const isModerator = user?.role === 'moderator';
  const students = useStudents();
  const homework = useHomework(isModerator ? {} : { scope: 'mine' });
  const [filter, setFilter] = useState<Filter>('all');
  const [createOpen, setCreateOpen] = useState(false);

  const list = useMemo(() => {
    const all = homework.data ?? [];
    const filtered = filter === 'all' ? all : all.filter((h) => h.status === filter);
    const order: Record<string, number> = {
      assigned: 0,
      rejected: 1,
      submitted: 2,
      approved: 3,
    };
    return [...filtered].sort(
      (a, b) => (order[a.status] ?? 9) - (order[b.status] ?? 9) || +new Date(b.assigned_at) - +new Date(a.assigned_at),
    );
  }, [homework.data, filter]);

  const studentName = (studentId: number) =>
    students.data?.find((s) => s.id === studentId)?.full_name ?? `#${studentId}`;

  return (
    <Screen
      title={t('homework.title')}
      subtitle={
        isModerator
          ? `${(homework.data ?? []).filter((h) => h.status === 'submitted').length} ${t('home.reviewNeeded').toLowerCase()}`
          : undefined
      }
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
      refreshing={homework.loading}
      onRefresh={() => void homework.reload()}
    >
      <View style={styles.filters}>
        <Chip label={t('common.all')} selected={filter === 'all'} onPress={() => setFilter('all')} />
        <Chip label={t('homework.assigned')} selected={filter === 'assigned'} onPress={() => setFilter('assigned')} />
        <Chip label={t('homework.submitted')} selected={filter === 'submitted'} onPress={() => setFilter('submitted')} />
        <Chip label={t('homework.approved')} selected={filter === 'approved'} onPress={() => setFilter('approved')} />
        <Chip label={t('homework.rejected')} selected={filter === 'rejected'} onPress={() => setFilter('rejected')} />
      </View>

      {list.length === 0 ? (
        <EmptyState icon="book" title={t('homework.empty')} />
      ) : (
        list.map((hw) => (
          <HomeworkCard
            key={hw.id}
            homework={hw}
            studentName={isModerator ? studentName(hw.student_id) : null}
            onPress={() => router.push(`/homework/${hw.id}`)}
          />
        ))
      )}

      {isModerator ? (
        <NewHomeworkSheet
          visible={createOpen}
          onClose={() => setCreateOpen(false)}
          students={students.data ?? []}
          onCreated={() => void homework.reload()}
        />
      ) : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  filters: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.sm },
});
