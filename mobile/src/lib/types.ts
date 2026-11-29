export type Role = 'moderator' | 'student' | 'parent';

export type HomeworkStatus = 'assigned' | 'submitted' | 'approved' | 'rejected';
export type SessionStatus = 'planned' | 'done' | 'cancelled';
export type Locale = 'fr' | 'en';

export interface User {
  id: number;
  email: string;
  full_name: string;
  role: Role;
  phone: string | null;
  locale: Locale;
  push_token: string | null;
  created_at: string;
  parent_ids?: number[];
  student_ids?: number[];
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
  method: 'cash' | 'transfer' | 'other';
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

export type NotificationKind =
  | 'homework_daily'
  | 'payment_due'
  | 'homework_new'
  | 'homework_reviewed'
  | 'session_planned'
  | 'info';

export interface AppNotification {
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
