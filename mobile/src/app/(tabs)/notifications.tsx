import { useRouter } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { Button } from '@/components/button';
import { Screen } from '@/components/screen';
import { AppIconName, AppSymbol } from '@/components/symbol';
import { EmptyState } from '@/components/ui';
import { api } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { useI18n, formatDateTime } from '@/lib/i18n';
import { useNotifications } from '@/lib/notify-context';
import { AppNotification, NotificationKind } from '@/lib/types';
import { useTheme } from '@/hooks/use-theme';
import { GlassSurface } from '@/theme/glass';
import { Radius, Spacing, font } from '@/theme/tokens';

const KIND_ICONS: Record<NotificationKind, AppIconName> = {
  homework_daily: 'book',
  payment_due: 'creditCard',
  homework_new: 'squareStack',
  homework_reviewed: 'checkCircle',
  session_planned: 'calendar',
  info: 'info',
};

export default function NotificationsScreen() {
  const { t, locale } = useI18n();
  const colors = useTheme();
  const router = useRouter();
  const { refresh: refreshCount } = useNotifications();

  const [items, setItems] = useState<AppNotification[]>([]);
  const [loading, setLoading] = useState(true);

  const load = async () => {
    try {
      const { notifications } = await api.listNotifications();
      setItems(notifications);
      void refreshCount();
    } catch {
      // offline
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void load();
  }, []);

  const unread = useMemo(() => items.filter((n) => !n.read_at).length, [items]);

  const open = async (notification: AppNotification) => {
    if (!notification.read_at) {
      try {
        await api.markRead(notification.id);
        setItems((current) =>
          current.map((n) => (n.id === notification.id ? { ...n, read_at: new Date().toISOString() } : n)),
        );
        void refreshCount();
      } catch {
        // ignore
      }
    }
    const data = notification.data ?? {};
    const homeworkId = Number(data.homework_id ?? 0);
    const studentId = Number(data.student_id ?? 0);
    if (homeworkId) router.push(`/homework/${homeworkId}`);
    else if (studentId) router.push(`/students/${studentId}`);
  };

  return (
    <Screen
      title={t('notifications.title')}
      subtitle={unread > 0 ? t('notifications.unreadCount', { count: unread }) : undefined}
      right={
        unread > 0 ? (
          <Pressable
            onPress={async () => {
              try {
                await api.markAllRead();
                await load();
              } catch {
                // ignore
              }
            }}
            hitSlop={8}
            style={({ pressed }) => (pressed ? { opacity: 0.6 } : null)}
          >
            <Text style={[font('footnote'), { color: colors.accent }]}>{t('notifications.markAllRead')}</Text>
          </Pressable>
        ) : undefined
      }
      refreshing={loading}
      onRefresh={load}
    >
      {items.length === 0 ? (
        <EmptyState icon="inbox" title={t('notifications.empty')} />
      ) : (
        items.map((notification) => (
          <Pressable
            key={notification.id}
            onPress={() => void open(notification)}
            style={({ pressed }) => (pressed ? { opacity: 0.65 } : null)}
          >
            <GlassSurface radius={Radius.large} style={styles.item}>
              <View
                style={[
                  styles.iconBubble,
                  { backgroundColor: notification.read_at ? colors.fill : colors.accentMuted },
                ]}
              >
                <AppSymbol
                  name={KIND_ICONS[notification.kind] ?? 'info'}
                  size={18}
                  color={notification.read_at ? colors.secondaryLabel : colors.accent}
                  weight="semibold"
                />
              </View>
              <View style={styles.itemBody}>
                <Text style={[font('headline'), { color: colors.label }]} numberOfLines={2}>
                  {notification.title}
                </Text>
                {notification.body ? (
                  <Text style={[font('footnote'), { color: colors.secondaryLabel }]} numberOfLines={3}>
                    {notification.body}
                  </Text>
                ) : null}
                <Text style={[font('caption1'), { color: colors.tertiaryLabel }]}>
                  {formatDateTime(notification.created_at, locale)}
                </Text>
              </View>
              {!notification.read_at ? (
                <View style={[styles.dot, { backgroundColor: colors.accent }]} />
              ) : null}
            </GlassSurface>
          </Pressable>
        ))
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  item: { padding: Spacing.lg, flexDirection: 'row', alignItems: 'flex-start', gap: Spacing.md },
  iconBubble: {
    width: 34,
    height: 34,
    borderRadius: Radius.small + 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  itemBody: { flex: 1, gap: 2 },
  dot: { width: 8, height: 8, borderRadius: 4, marginTop: 6 },
});
