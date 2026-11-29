/**
 * Content cards used across the dashboard and the list screens.
 */

import { ReactNode } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { AppSymbol, AppIconName } from './symbol';
import { Avatar, StatusChip } from './ui';
import { formatDateTime, useI18n } from '@/lib/i18n';
import { Homework, Session, User } from '@/lib/types';
import { useTheme } from '@/hooks/use-theme';
import { GlassSurface } from '@/theme/glass';
import { Radius, Spacing, StatusTone, font } from '@/theme/tokens';

export function sessionTone(status: Session['status']): StatusTone {
  if (status === 'done') return 'green';
  if (status === 'cancelled') return 'neutral';
  return 'accent';
}

export function homeworkTone(status: Homework['status']): StatusTone {
  switch (status) {
    case 'approved':
      return 'green';
    case 'submitted':
      return 'accent';
    case 'rejected':
      return 'red';
    default:
      return 'orange';
  }
}

export function SessionCard({
  session,
  studentName,
  onPress,
}: {
  session: Session;
  studentName?: string | null;
  onPress?: () => void;
}) {
  const colors = useTheme();
  const { t, locale } = useI18n();
  const tone = sessionTone(session.status);

  return (
    <GlassSurface radius={Radius.large} style={styles.card}>
      <View style={styles.cardHeader}>
        <View style={styles.cardIcon}>
          <AppSymbol name="calendar" size={18} color={colors.accent} weight="semibold" />
        </View>
        <View style={styles.cardBody}>
          <Text style={[font('headline'), { color: colors.label }]} numberOfLines={1}>
            {session.subject}
          </Text>
          <Text style={[font('footnote'), { color: colors.secondaryLabel }]} numberOfLines={1}>
            {formatDateTime(session.scheduled_at, locale)} · {session.duration_min} {t('common.minutes')}
          </Text>
          {studentName ? (
            <Text style={[font('footnote'), { color: colors.tertiaryLabel }]} numberOfLines={1}>
              {studentName}
            </Text>
          ) : null}
        </View>
        <StatusChip label={t(`sessions.${session.status}` as never)} tone={tone} />
      </View>
    </GlassSurface>
  );
}

export function HomeworkCard({
  homework,
  studentName,
  onPress,
  action,
}: {
  homework: Homework;
  studentName?: string | null;
  onPress?: () => void;
  action?: ReactNode;
}) {
  const colors = useTheme();
  const { t, locale } = useI18n();
  const tone = homeworkTone(homework.status);

  return (
    <GlassSurface radius={Radius.large} style={styles.card}>
      <View style={styles.cardHeader}>
        <View style={styles.cardIcon}>
          <AppSymbol name="book" size={18} color={colors.orange} weight="semibold" />
        </View>
        <View style={styles.cardBody}>
          <Text style={[font('headline'), { color: colors.label }]} numberOfLines={2}>
            {homework.title}
          </Text>
          {homework.instructions ? (
            <Text style={[font('footnote'), { color: colors.secondaryLabel }]} numberOfLines={2}>
              {homework.instructions}
            </Text>
          ) : null}
          <Text style={[font('caption1'), { color: colors.tertiaryLabel }]}>
            {homework.due_at
              ? `${t('homework.due')} · ${formatDateTime(homework.due_at, locale)}`
              : t('homework.dueNone')}
          </Text>
          {studentName ? (
            <Text style={[font('caption1'), { color: colors.tertiaryLabel }]} numberOfLines={1}>
              {studentName}
            </Text>
          ) : null}
        </View>
        <StatusChip label={t(`homework.${homework.status}` as never)} tone={tone} />
      </View>
      {action ? <View style={styles.cardAction}>{action}</View> : null}
    </GlassSurface>
  );
}

export function UserCard({
  user,
  subtitle,
  right,
  onPress,
  icon,
}: {
  user: User;
  subtitle?: string;
  right?: ReactNode;
  onPress?: () => void;
  icon?: AppIconName;
}) {
  const colors = useTheme();
  const body = (
    <GlassSurface radius={Radius.large} style={styles.card}>
      <View style={styles.cardHeader}>
        <Avatar name={user.full_name} />
        <View style={styles.cardBody}>
          <Text style={[font('headline'), { color: colors.label }]} numberOfLines={1}>
            {user.full_name}
          </Text>
          {subtitle ? (
            <Text style={[font('footnote'), { color: colors.secondaryLabel }]} numberOfLines={1}>
              {subtitle}
            </Text>
          ) : null}
        </View>
        {right}
      </View>
    </GlassSurface>
  );

  if (!onPress) return body;
  return (
    <Pressable onPress={onPress} style={({ pressed }) => (pressed ? { opacity: 0.65 } : null)}>
      {body}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  card: { padding: Spacing.lg },
  cardHeader: { flexDirection: 'row', alignItems: 'flex-start', gap: Spacing.md },
  cardIcon: {
    width: 34,
    height: 34,
    borderRadius: Radius.small + 2,
    backgroundColor: 'rgba(0,122,255,0.12)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  cardBody: { flex: 1, gap: 2 },
  cardAction: { marginTop: Spacing.md },
  tapOverlay: { position: 'absolute', inset: 0 },
});
