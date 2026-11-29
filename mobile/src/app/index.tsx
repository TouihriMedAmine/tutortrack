import { Redirect } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { useEffect } from 'react';

import { useAuth } from '@/lib/auth';
import { useSettings } from '@/lib/settings';

SplashScreen.preventAutoHideAsync().catch(() => undefined);

export default function Gate() {
  const { user, loading } = useAuth();
  const { ready } = useSettings();

  useEffect(() => {
    if (ready && !loading) {
      void SplashScreen.hideAsync().catch(() => undefined);
    }
  }, [ready, loading]);

  if (!ready || loading) return null;

  return <Redirect href={user ? '/(tabs)' : '/login'} />;
}
