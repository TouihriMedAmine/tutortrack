/**
 * Small data-fetching helpers shared by the screens.
 */

import { useCallback, useEffect, useState } from 'react';

import { api } from './api';
import { Balance, Homework, Session, User } from './types';

export function useAsyncData<T>(loader: () => Promise<T>, deps: unknown[] = []) {
  const [data, setData] = useState<T | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // eslint-disable-next-line react-hooks/exhaustive-deps
  const reload = useCallback(async () => {
    try {
      const result = await loader();
      setData(result);
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'error');
    } finally {
      setLoading(false);
    }
  }, deps);

  useEffect(() => {
    void reload();
  }, [reload]);

  return { data, loading, error, reload, setData };
}

export function useSessions(params: { mine?: boolean; student_id?: number } = {}) {
  return useAsyncData<Session[]>(
    async () => (await api.listSessions(params)).sessions,
    [params.mine ?? false, params.student_id],
  );
}

export function useHomework(params: { scope?: 'mine'; student_id?: number; status?: string } = {}) {
  return useAsyncData<Homework[]>(
    async () => (await api.listHomework(params)).homework,
    [params.scope ?? '', params.student_id, params.status ?? ''],
  );
}

export function useStudents() {
  return useAsyncData<User[]>(async () => (await api.listUsers('student')).users, []);
}

export function useParents() {
  return useAsyncData<User[]>(async () => (await api.listUsers('parent')).users, []);
}

export function useBalance(studentId: number | null) {
  return useAsyncData<Balance | null>(
    async () => (studentId ? (await api.balance(studentId)).balance : null),
    [studentId],
  );
}

/** Children of a parent account. */
export async function loadChildren(parentId: number): Promise<User[]> {
  const { student_ids } = await api.getUser(parentId);
  const children = await Promise.all(
    student_ids.map(async (id) => (await api.getUser(id)).user),
  );
  return children;
}

/** Sessions that happened in the current week. */
export function sessionsThisWeek(sessions: Session[]): Session[] {
  const now = new Date();
  const monday = new Date(now);
  const day = (monday.getDay() + 6) % 7;
  monday.setDate(monday.getDate() - day);
  monday.setHours(0, 0, 0, 0);
  return sessions.filter((s) => {
    const date = new Date(s.scheduled_at);
    return date >= monday && date <= now && s.status !== 'cancelled';
  });
}

export function upcomingSessions(sessions: Session[]): Session[] {
  const now = Date.now();
  return sessions
    .filter((s) => s.status === 'planned' && new Date(s.scheduled_at).getTime() >= now)
    .sort((a, b) => +new Date(a.scheduled_at) - +new Date(b.scheduled_at));
}

export function pendingHomework(homework: Homework[]): Homework[] {
  return homework.filter((h) => h.status === 'assigned' || h.status === 'rejected');
}
