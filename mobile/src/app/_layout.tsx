import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { ReactNode } from 'react';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { ReminderScheduler } from '@/components/reminder-scheduler';
import { AuthProvider } from '@/lib/auth';
import { I18nProvider } from '@/lib/i18n';
import { SettingsProvider, useSettings } from '@/lib/settings';

function I18nBridge({ children }: { children: ReactNode }) {
  const { locale, setLocale } = useSettings();
  return (
    <I18nProvider locale={locale} setLocale={setLocale}>
      {children}
    </I18nProvider>
  );
}

export default function RootLayout() {
  return (
    <SafeAreaProvider>
      <SettingsProvider>
        <I18nBridge>
          <AuthProvider>
            <ReminderScheduler />
            <StatusBar style="auto" />
            <Stack
              screenOptions={{
                headerShown: false,
                animation: 'slide_from_right',
                contentStyle: { backgroundColor: 'transparent' },
              }}
            >
              <Stack.Screen name="index" />
              <Stack.Screen name="login" options={{ animation: 'fade' }} />
              <Stack.Screen name="(tabs)" options={{ animation: 'fade' }} />
              <Stack.Screen name="students/index" />
              <Stack.Screen name="students/[id]" />
              <Stack.Screen name="homework/[id]" />
              <Stack.Screen name="child/[id]" />
            </Stack>
          </AuthProvider>
        </I18nBridge>
      </SettingsProvider>
    </SafeAreaProvider>
  );
}
