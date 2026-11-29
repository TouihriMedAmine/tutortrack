/**
 * Runtime settings: server address + UI language, persisted on the device.
 */

import AsyncStorage from '@react-native-async-storage/async-storage';
import { createContext, ReactNode, useCallback, useContext, useEffect, useMemo, useState } from 'react';

import { DEFAULT_API_BASE_URL, getApiBaseUrl, normalizeBaseUrl, setApiBaseUrl } from './api';
import { Locale } from './types';

const KEY_BASE_URL = 'tutortrack.apiBaseUrl';
const KEY_LOCALE = 'tutortrack.locale';

interface SettingsValue {
  ready: boolean;
  apiBaseUrl: string;
  setApiBaseUrl: (url: string) => Promise<void>;
  locale: Locale;
  setLocale: (locale: Locale) => Promise<void>;
}

const SettingsContext = createContext<SettingsValue | null>(null);

export function SettingsProvider({ children }: { children: ReactNode }) {
  const [ready, setReady] = useState(false);
  const [apiBaseUrl, setApiBaseUrlState] = useState(getApiBaseUrl());
  const [locale, setLocaleState] = useState<Locale>('fr');

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const [storedUrl, storedLocale] = await Promise.all([
          AsyncStorage.getItem(KEY_BASE_URL),
          AsyncStorage.getItem(KEY_LOCALE),
        ]);
        if (cancelled) return;
        if (storedUrl) {
          const normalized = normalizeBaseUrl(storedUrl);
          setApiBaseUrl(normalized);
          setApiBaseUrlState(normalized);
        } else {
          setApiBaseUrlState(DEFAULT_API_BASE_URL);
        }
        if (storedLocale === 'fr' || storedLocale === 'en') setLocaleState(storedLocale);
      } catch {
        // fall back to defaults
      } finally {
        if (!cancelled) setReady(true);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  const updateApiBaseUrl = useCallback(async (url: string) => {
    const normalized = normalizeBaseUrl(url);
    setApiBaseUrl(normalized);
    setApiBaseUrlState(normalized);
    await AsyncStorage.setItem(KEY_BASE_URL, normalized).catch(() => undefined);
  }, []);

  const updateLocale = useCallback(async (next: Locale) => {
    setLocaleState(next);
    await AsyncStorage.setItem(KEY_LOCALE, next).catch(() => undefined);
  }, []);

  const value = useMemo<SettingsValue>(
    () => ({
      ready,
      apiBaseUrl,
      setApiBaseUrl: updateApiBaseUrl,
      locale,
      setLocale: updateLocale,
    }),
    [ready, apiBaseUrl, updateApiBaseUrl, locale, updateLocale],
  );

  return <SettingsContext.Provider value={value}>{children}</SettingsContext.Provider>;
}

export function useSettings(): SettingsValue {
  const ctx = useContext(SettingsContext);
  if (!ctx) throw new Error('useSettings must be used inside SettingsProvider');
  return ctx;
}
