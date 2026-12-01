/**
 * Typed API client for the TutorTrack server.
 *
 * The base URL is configurable at runtime (Settings screen) because the server
 * runs on another PC whose LAN IP can change.
 */

import type {
  AppNotification,
  Balance,
  Homework,
  HomeworkPhoto,
  Payment,
  Session,
  User,
} from './types';

/**
 * Base URL of the hosted API.
 *
 * `EXPO_PUBLIC_API_BASE_URL` is inlined at build time, so each EAS build
 * profile can point at a different server without touching the source. The
 * fallback is the production server; the app never points at localhost.
 */
export const DEFAULT_API_BASE_URL =
  process.env.EXPO_PUBLIC_API_BASE_URL?.trim() || 'https://tutortrack.enzonic.dev/api';

let baseUrl = DEFAULT_API_BASE_URL;
let authToken: string | null = null;

export function normalizeBaseUrl(url: string): string {
  const trimmed = url.trim().replace(/\/+$/, '');
  if (!trimmed) return DEFAULT_API_BASE_URL;
  return trimmed.startsWith('http') ? trimmed : `http://${trimmed}`;
}

export function setApiBaseUrl(url: string) {
  baseUrl = normalizeBaseUrl(url);
}

export function getApiBaseUrl() {
  return baseUrl;
}

export function setAuthToken(token: string | null) {
  authToken = token;
}

export function getAuthToken() {
  return authToken;
}

export class ApiError extends Error {
  status: number;
  constructor(message: string, status: number) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
  }
}

type Method = 'GET' | 'POST' | 'PATCH' | 'DELETE';

async function request<T>(
  path: string,
  options: { method?: Method; body?: unknown; query?: Record<string, string | number | boolean | undefined> } = {},
): Promise<T> {
  const { method = 'GET', body, query } = options;
  let url = `${baseUrl}${path}`;

  if (query) {
    const params = Object.entries(query)
      .filter(([, v]) => v !== undefined && v !== '')
      .map(([k, v]) => `${encodeURIComponent(k)}=${encodeURIComponent(String(v))}`);
    if (params.length) url += `?${params.join('&')}`;
  }

  const headers: Record<string, string> = { Accept: 'application/json' };
  if (body !== undefined) headers['Content-Type'] = 'application/json';
  if (authToken) headers.Authorization = `Bearer ${authToken}`;

  let response: Response;
  try {
    response = await fetch(url, {
      method,
      headers,
      body: body === undefined ? undefined : JSON.stringify(body),
    });
  } catch {
    throw new ApiError('network', 0);
  }

  const text = await response.text();
  let payload: unknown = null;
  if (text) {
    try {
      payload = JSON.parse(text);
    } catch {
      payload = null;
    }
  }

  if (!response.ok) {
    const message =
      payload && typeof payload === 'object' && 'error' in payload
        ? String((payload as { error: unknown }).error)
        : `HTTP ${response.status}`;
    throw new ApiError(message, response.status);
  }

  return payload as T;
}

/** Multipart upload used for homework photos. */
async function upload<T>(path: string, form: FormData): Promise<T> {
  const headers: Record<string, string> = { Accept: 'application/json' };
  if (authToken) headers.Authorization = `Bearer ${authToken}`;

  let response: Response;
  try {
    response = await fetch(`${baseUrl}${path}`, { method: 'POST', headers, body: form });
  } catch {
    throw new ApiError('network', 0);
  }

  const text = await response.text();
  let payload: unknown = null;
  if (text) {
    try {
      payload = JSON.parse(text);
    } catch {
      payload = null;
    }
  }
  if (!response.ok) {
    const message =
      payload && typeof payload === 'object' && 'error' in payload
        ? String((payload as { error: unknown }).error)
        : `HTTP ${response.status}`;
    throw new ApiError(message, response.status);
  }
  return payload as T;
}

export const api = {
  // ---- auth -------------------------------------------------------------
  login: (email: string, password: string) =>
    request<{ token: string; user: User }>('/auth/login', {
      method: 'POST',
      body: { email, password },
    }),
  me: () => request<{ user: User }>('/auth/me'),
  updateMe: (patch: Partial<Pick<User, 'full_name' | 'phone' | 'locale'>> & { push_token?: string }) =>
    request<{ user: User }>('/users/me', { method: 'PATCH', body: patch }),

  // ---- users (moderator) ------------------------------------------------
  listUsers: (role?: 'student' | 'parent' | 'moderator') =>
    request<{ users: User[] }>('/users', { query: { role } }),
  getUser: (id: number) =>
    request<{ user: User; parent_ids: number[]; student_ids: number[] }>(`/users/${id}`),
  createUser: (payload: {
    email: string;
    password: string;
    full_name: string;
    role: 'student' | 'parent';
    phone?: string;
    parent_id?: number;
  }) => request<{ user: User }>('/users', { method: 'POST', body: payload }),
  updateUser: (id: number, patch: Record<string, unknown>) =>
    request<{ user: User }>(`/users/${id}`, { method: 'PATCH', body: patch }),
  deleteUser: (id: number) => request<{ ok: true }>(`/users/${id}`, { method: 'DELETE' }),

  link: (parent_id: number, student_id: number) =>
    request<{ link: { id: number } }>('/links', {
      method: 'POST',
      body: { parent_id, student_id },
    }),
  unlink: (id: number) => request<{ ok: true }>(`/links/${id}`, { method: 'DELETE' }),

  // ---- sessions ---------------------------------------------------------
  listSessions: (params: { student_id?: number; mine?: boolean; from?: string; to?: string } = {}) =>
    request<{ sessions: Session[] }>('/sessions', { query: params }),
  createSession: (payload: {
    student_id: number;
    subject: string;
    scheduled_at: string;
    duration_min?: number;
    status?: string;
    notes?: string;
  }) => request<{ session: Session }>('/sessions', { method: 'POST', body: payload }),
  updateSession: (id: number, patch: Record<string, unknown>) =>
    request<{ session: Session }>(`/sessions/${id}`, { method: 'PATCH', body: patch }),
  deleteSession: (id: number) => request<{ ok: true }>(`/sessions/${id}`, { method: 'DELETE' }),

  // ---- payments ---------------------------------------------------------
  listPayments: (student_id?: number) =>
    request<{ payments: Payment[] }>('/payments', { query: { student_id } }),
  createPayment: (payload: {
    student_id: number;
    amount_cents: number;
    sessions_count: number;
    paid_at?: string;
    method?: string;
    note?: string;
  }) => request<{ payment: Payment }>('/payments', { method: 'POST', body: payload }),
  deletePayment: (id: number) => request<{ ok: true }>(`/payments/${id}`, { method: 'DELETE' }),
  balance: (student_id: number) => request<{ balance: Balance }>(`/students/${student_id}/balance`),

  // ---- homework ---------------------------------------------------------
  listHomework: (params: { student_id?: number; status?: string; scope?: 'mine' } = {}) =>
    request<{ homework: Homework[] }>('/homework', { query: params }),
  getHomework: (id: number) =>
    request<{ homework: Homework; photos: HomeworkPhoto[] }>(`/homework/${id}`),
  createHomework: (payload: {
    student_id: number;
    title: string;
    instructions?: string;
    due_at?: string | null;
  }) => request<{ homework: Homework }>('/homework', { method: 'POST', body: payload }),
  updateHomework: (id: number, patch: Record<string, unknown>) =>
    request<{ homework: Homework }>(`/homework/${id}`, { method: 'PATCH', body: patch }),
  deleteHomework: (id: number) => request<{ ok: true }>(`/homework/${id}`, { method: 'DELETE' }),
  homeworkPhotos: (id: number) => request<{ photos: HomeworkPhoto[] }>(`/homework/${id}/photos`),
  submitHomeworkPhotos: async (id: number, files: { uri: string; name: string; type: string }[]) => {
    const form = new FormData();
    for (const file of files) {
      form.append('file', { uri: file.uri, name: file.name, type: file.type } as unknown as Blob);
    }
    return upload<{ photos: HomeworkPhoto[] }>(`/homework/${id}/photos`, form);
  },
  reviewHomework: (id: number, decision: 'approve' | 'reject', note?: string) =>
    request<{ homework: Homework }>(`/homework/${id}/review`, {
      method: 'POST',
      body: { decision, note },
    }),

  // ---- notifications -----------------------------------------------------
  listNotifications: () => request<{ notifications: AppNotification[] }>('/notifications'),
  unreadCount: () => request<{ count: number }>('/notifications/unread-count'),
  markAllRead: () => request<{ ok: true }>('/notifications/read-all', { method: 'POST' }),
  markRead: (id: number) =>
    request<{ notification: AppNotification }>(`/notifications/${id}/read`, { method: 'POST' }),

  health: () => request<{ ok: boolean }>('/health'),
};
