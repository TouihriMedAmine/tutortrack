/**
 * Shared types — mirror `docs/API.md` "Data model" exactly.
 */

export type Role = 'moderator' | 'student' | 'parent';
export type HomeworkStatus = 'assigned' | 'submitted' | 'approved' | 'rejected';
export type SessionStatus = 'planned' | 'done' | 'cancelled';
export type PaymentMethod = 'cash' | 'transfer' | 'other';
export type Locale = 'fr' | 'en';

export type NotificationKind =
  | 'homework_daily'
  | 'payment_due'
  | 'homework_new'
  | 'homework_reviewed'
  | 'session_planned'
  | 'info';

export interface User {
  id: number;
  email: string;
  full_name: string;
  role: Role;
  phone: string | null;
  locale: Locale;
  push_token: string | null;
  created_at: string;
}

export interface Session {
  id: number;
  student_id: number;
  subject: string;
  scheduled_at: string;
  duration_min: number;
  status: SessionStatus;
  notes: string | null;
  created_at: string;
}

export interface Payment {
  id: number;
  student_id: number;
  amount_cents: number;
  sessions_count: number;
  paid_at: string;
  method: PaymentMethod;
  note: string | null;
  created_at: string;
}

export interface Homework {
  id: number;
  student_id: number;
  title: string;
  instructions: string | null;
  due_at: string | null;
  assigned_at: string;
  status: HomeworkStatus;
  submitted_at: string | null;
  reviewed_at: string | null;
  reviewer_note: string | null;
  created_at: string;
}

export interface HomeworkPhoto {
  id: number;
  homework_id: number;
  file_name: string;
  uploaded_at: string;
  url: string;
}

export interface Notification {
  id: number;
  user_id: number;
  kind: NotificationKind;
  title: string;
  body: string | null;
  data: Record<string, unknown> | null;
  read_at: string | null;
  created_at: string;
}

export interface Balance {
  student_id: number;
  bought: number;
  used: number;
  remaining: number;
  threshold: number;
  amount_cents_paid: number;
}

/** Identity attached to `req.user` once the JWT has been verified. */
export interface AuthUser {
  id: number;
  email: string;
  role: Role;
}

/** A user as returned by `GET /users` — students also carry `parent_ids`. */
export interface UserWithParents extends User {
  parent_ids?: number[];
}

declare global {
  // eslint-disable-next-line @typescript-eslint/no-namespace
  namespace Express {
    interface Request {
      user?: AuthUser;
    }
  }
}
