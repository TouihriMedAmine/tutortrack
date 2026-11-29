import { Tabs } from 'expo-router';

import { GlassTabBar } from '@/components/tab-bar';
import { useI18n } from '@/lib/i18n';
import { NotificationProvider } from '@/lib/notify-context';

export default function TabsLayout() {
  const { t } = useI18n();

  return (
    <NotificationProvider>
      <Tabs
        tabBar={(props) => <GlassTabBar {...props} />}
        screenOptions={{
          headerShown: false,
        }}
      >
        <Tabs.Screen name="index" options={{ title: t('tabs.home') }} />
        <Tabs.Screen name="sessions" options={{ title: t('tabs.sessions') }} />
        <Tabs.Screen name="homework" options={{ title: t('tabs.homework') }} />
        <Tabs.Screen name="notifications" options={{ title: t('tabs.notifications') }} />
        <Tabs.Screen name="profile" options={{ title: t('tabs.profile') }} />
      </Tabs>
    </NotificationProvider>
  );
}
