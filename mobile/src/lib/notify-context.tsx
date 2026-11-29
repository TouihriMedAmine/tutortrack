/**
 * Unread notification badge shared by the tab bar and the notifications screen.
 */

import { createContext, ReactNode, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { AppState } from 'react-native';

import { api } from './api';

interface NotifyValue {
  unread: number;
  refresh: () => Promise<void>;
  setUnread: (value: number) => void;
}

const NotifyContext = createContext<NotifyValue | null>(null);

export function NotificationProvider({ children }: { children: ReactNode }) {
  const [unread, setUnread] = useState(0);

  const refresh = useCallback(async () => {
    try {
      const { count } = await api.unreadCount();
      setUnread(count);
    } catch {
      // offline — keep the last known value
    }
  }, []);

  useEffect(() => {
    void refresh();
    const timer = setInterval(() => void refresh(), 60_000);
    const subscription = AppState.addEventListener('change', (state) => {
      if (state === 'active') void refresh();
    });
    return () => {
      clearInterval(timer);
      subscription.remove();
    };
  }, [refresh]);

  const value = useMemo<NotifyValue>(() => ({ unread, refresh, setUnread }), [unread, refresh]);

  return <NotifyContext.Provider value={value}>{children}</NotifyContext.Provider>;
}

export function useNotifications(): NotifyValue {
  const ctx = useContext(NotifyContext);
  if (!ctx) throw new Error('useNotifications must be used inside NotificationProvider');
  return ctx;
}
