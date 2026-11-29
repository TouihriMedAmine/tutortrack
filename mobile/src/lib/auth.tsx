/**
 * Authentication state: JWT in AsyncStorage, user profile from the server.
 */

import AsyncStorage from '@react-native-async-storage/async-storage';
import { createContext, ReactNode, useCallback, useContext, useEffect, useMemo, useState } from 'react';

import { api, ApiError, setAuthToken } from './api';
import { useSettings } from './settings';
import { User } from './types';

const KEY_TOKEN = 'tutortrack.token';

interface AuthValue {
  user: User | null;
  loading: boolean;
  signIn: (email: string, password: string) => Promise<void>;
  signOut: () => Promise<void>;
  refresh: () => Promise<void>;
  setUser: (user: User) => void;
}

const AuthContext = createContext<AuthValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const { ready: settingsReady } = useSettings();
  const [user, setUserState] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!settingsReady) return;
    let cancelled = false;
    (async () => {
      const token = await AsyncStorage.getItem(KEY_TOKEN).catch(() => null);
      if (!token) {
        if (!cancelled) setLoading(false);
        return;
      }
      setAuthToken(token);
      try {
        const { user: me } = await api.me();
        if (!cancelled) setUserState(me);
      } catch (error) {
        if (error instanceof ApiError && (error.status === 401 || error.status === 0)) {
          await AsyncStorage.removeItem(KEY_TOKEN).catch(() => undefined);
          setAuthToken(null);
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [settingsReady]);

  const signIn = useCallback(async (email: string, password: string) => {
    const { token, user: me } = await api.login(email.trim(), password);
    setAuthToken(token);
    await AsyncStorage.setItem(KEY_TOKEN, token).catch(() => undefined);
    setUserState(me);
  }, []);

  const signOut = useCallback(async () => {
    setAuthToken(null);
    await AsyncStorage.removeItem(KEY_TOKEN).catch(() => undefined);
    setUserState(null);
  }, []);

  const refresh = useCallback(async () => {
    try {
      const { user: me } = await api.me();
      setUserState(me);
    } catch {
      // keep the current user; screens surface their own errors
    }
  }, []);

  const value = useMemo<AuthValue>(
    () => ({ user, loading, signIn, signOut, refresh, setUser: setUserState }),
    [user, loading, signIn, signOut, refresh],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
