import { all, getPaymentThreshold, one, run } from './db.js';
import type {
  AuthUser,
  Balance,
  Locale,
  Notification,
  NotificationKind,
  Role,
  User,
} from './types.js';

export function nowIso(): string {
  return new Date().toISOString();
}

export interface UserRow {
  id: number;
  email: string;
  password_hash: string;
  full_name: string;
  role: Role;
  phone: string | null;
  locale: Locale;
  push_token: string | null;
  archived: number;
  created_at: string;
}

export function toUser(row: UserRow): User {
  return {
    id: row.id,
    email: row.email,
    full_name: row.full_name,
    role: row.role,
    phone: row.phone ?? null,
    locale: row.locale,
    push_token: row.push_token ?? null,
    created_at: row.created_at,
  };
}

export function findUserById(id: number): UserRow | undefined {
  return one<UserRow>('SELECT * FROM users WHERE id = ?', id);
}

export function findUserByEmail(email: string): UserRow | undefined {
  return one<UserRow>('SELECT * FROM users WHERE email = ?', email);
}

export function parentIdsOf(studentId: number): number[] {
  return all<{ parent_id: number }>(
    'SELECT parent_id FROM parent_student_links WHERE student_id = ? ORDER BY parent_id',
    studentId,
  ).map((row) => row.parent_id);
}

export function studentIdsOf(parentId: number): number[] {
  return all<{ student_id: number }>(
    'SELECT student_id FROM parent_student_links WHERE parent_id = ? ORDER BY student_id',
    parentId,
  ).map((row) => row.student_id);
}

/**
 * bought  = SUM(sessions_count) over payments
 * used    = COUNT of sessions with status 'done'
 * remaining = max(0, bought - used)
 */
export function computeBalance(studentId: number): Balance {
  const payments = one<{ bought: number | null; amount_cents_paid: number | null }>(
    'SELECT SUM(sessions_count) AS bought, SUM(amount_cents) AS amount_cents_paid FROM payments WHERE student_id = ?',
    studentId,
  );
  const sessions = one<{ used: number | null }>(
    "SELECT COUNT(*) AS used FROM sessions WHERE student_id = ? AND status = 'done'",
    studentId,
  );
  const bought = Math.max(0, Number(payments?.bought ?? 0));
  const used = Math.max(0, Number(sessions?.used ?? 0));
  const amountCentsPaid = Math.max(0, Number(payments?.amount_cents_paid ?? 0));
  return {
    student_id: studentId,
    bought,
    used,
    remaining: Math.max(0, bought - used),
    threshold: getPaymentThreshold(),
    amount_cents_paid: amountCentsPaid,
  };
}

export interface NotificationRow {
  id: number;
  user_id: number;
  kind: NotificationKind;
  title: string;
  body: string | null;
  data: string | null;
  read_at: string | null;
  created_at: string;
}

export function toNotification(row: NotificationRow): Notification {
  return {
    id: row.id,
    user_id: row.user_id,
    kind: row.kind,
    title: row.title,
    body: row.body ?? null,
    data: parseJsonObject(row.data),
    read_at: row.read_at ?? null,
    created_at: row.created_at,
  };
}

export function parseJsonObject(value: string | null): Record<string, unknown> | null {
  if (!value) return null;
  try {
    const parsed: unknown = JSON.parse(value);
    if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
      return parsed as Record<string, unknown>;
    }
    return null;
  } catch {
    return null;
  }
}

export function insertNotification(
  userId: number,
  kind: NotificationKind,
  title: string,
  body: string | null,
  data: Record<string, unknown> | null,
): Notification {
  const createdAt = nowIso();
  const result = run(
    'INSERT INTO notifications (user_id, kind, title, body, data, read_at, created_at) VALUES (?, ?, ?, ?, ?, NULL, ?)',
    userId,
    kind,
    title,
    body,
    data ? JSON.stringify(data) : null,
    createdAt,
  );
  return {
    id: result.lastInsertRowid,
    user_id: userId,
    kind,
    title,
    body,
    data,
    read_at: null,
    created_at: createdAt,
  };
}

/**
 * Student ids the actor is allowed to read. `null` means "no restriction"
 * (a moderator sees everybody).
 */
export function visibleStudentIds(actor: AuthUser): number[] | null {
  if (actor.role === 'moderator') return null;
  if (actor.role === 'student') return [actor.id];
  return studentIdsOf(actor.id);
}

/** Ownership check used by the balance / homework / sessions endpoints. */
export function canViewStudent(actor: AuthUser, studentId: number): boolean {
  if (actor.role === 'moderator') return true;
  if (actor.role === 'student') return actor.id === studentId;
  return studentIdsOf(actor.id).includes(studentId);
}
