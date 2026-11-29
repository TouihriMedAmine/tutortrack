import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';

import { config, ensureDirs } from './config.js';

export type SqlParam = string | number | null | bigint | Uint8Array;

ensureDirs();

export const db = new DatabaseSync(config.dbPath);

db.exec('PRAGMA journal_mode = WAL');
db.exec('PRAGMA foreign_keys = ON');

const SCHEMA = `
CREATE TABLE IF NOT EXISTS users (
  id            INTEGER PRIMARY KEY AUTOINCREMENT,
  email         TEXT NOT NULL COLLATE NOCASE UNIQUE,
  password_hash TEXT NOT NULL,
  full_name     TEXT NOT NULL,
  role          TEXT NOT NULL CHECK (role IN ('moderator', 'student', 'parent')),
  phone         TEXT,
  locale        TEXT NOT NULL DEFAULT 'fr',
  push_token    TEXT,
  archived      INTEGER NOT NULL DEFAULT 0,
  created_at    TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS parent_student_links (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  parent_id  INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  student_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  created_at TEXT NOT NULL,
  UNIQUE (parent_id, student_id)
);

CREATE TABLE IF NOT EXISTS sessions (
  id           INTEGER PRIMARY KEY AUTOINCREMENT,
  student_id   INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  subject      TEXT NOT NULL,
  scheduled_at TEXT NOT NULL,
  duration_min INTEGER NOT NULL DEFAULT 60,
  status       TEXT NOT NULL DEFAULT 'planned' CHECK (status IN ('planned', 'done', 'cancelled')),
  notes        TEXT,
  created_at   TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS payments (
  id             INTEGER PRIMARY KEY AUTOINCREMENT,
  student_id     INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  amount_cents   INTEGER NOT NULL DEFAULT 0,
  sessions_count INTEGER NOT NULL DEFAULT 0,
  paid_at        TEXT NOT NULL,
  method         TEXT NOT NULL DEFAULT 'cash' CHECK (method IN ('cash', 'transfer', 'other')),
  note           TEXT,
  created_at     TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS homework (
  id            INTEGER PRIMARY KEY AUTOINCREMENT,
  student_id    INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  title         TEXT NOT NULL,
  instructions  TEXT,
  due_at        TEXT,
  assigned_at   TEXT NOT NULL,
  status        TEXT NOT NULL DEFAULT 'assigned'
                CHECK (status IN ('assigned', 'submitted', 'approved', 'rejected')),
  submitted_at  TEXT,
  reviewed_at   TEXT,
  reviewer_note TEXT,
  created_at    TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS homework_photos (
  id          INTEGER PRIMARY KEY AUTOINCREMENT,
  homework_id INTEGER NOT NULL REFERENCES homework(id) ON DELETE CASCADE,
  file_name   TEXT NOT NULL,
  uploaded_at TEXT NOT NULL,
  url         TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS notifications (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id    INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  kind       TEXT NOT NULL,
  title      TEXT NOT NULL,
  body       TEXT,
  data       TEXT,
  read_at    TEXT,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS notification_log (
  id          INTEGER PRIMARY KEY AUTOINCREMENT,
  dedupe_key  TEXT NOT NULL UNIQUE,
  created_at  TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS job_runs (
  job      TEXT NOT NULL,
  run_date TEXT NOT NULL,
  ran_at   TEXT NOT NULL,
  PRIMARY KEY (job, run_date)
);

CREATE TABLE IF NOT EXISTS settings (
  key   TEXT PRIMARY KEY,
  value TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_sessions_student ON sessions (student_id);
CREATE INDEX IF NOT EXISTS idx_sessions_scheduled ON sessions (scheduled_at);
CREATE INDEX IF NOT EXISTS idx_payments_student ON payments (student_id);
CREATE INDEX IF NOT EXISTS idx_homework_student ON homework (student_id);
CREATE INDEX IF NOT EXISTS idx_homework_status ON homework (status);
CREATE INDEX IF NOT EXISTS idx_photos_homework ON homework_photos (homework_id);
CREATE INDEX IF NOT EXISTS idx_notifications_user ON notifications (user_id, read_at);
CREATE INDEX IF NOT EXISTS idx_links_parent ON parent_student_links (parent_id);
CREATE INDEX IF NOT EXISTS idx_links_student ON parent_student_links (student_id);
`;

db.exec(SCHEMA);

/* ------------------------------------------------------------------ */
/* Query helpers                                                       */
/* ------------------------------------------------------------------ */

export function all<T = Record<string, unknown>>(sql: string, ...params: SqlParam[]): T[] {
  return db.prepare(sql).all(...params) as unknown as T[];
}

export function one<T = Record<string, unknown>>(
  sql: string,
  ...params: SqlParam[]
): T | undefined {
  return db.prepare(sql).get(...params) as unknown as T | undefined;
}

export function run(sql: string, ...params: SqlParam[]): { changes: number; lastInsertRowid: number } {
  const result = db.prepare(sql).run(...params);
  return {
    changes: Number(result.changes),
    lastInsertRowid: Number(result.lastInsertRowid),
  };
}

/** `INSERT OR IGNORE` — returns `true` when the row was actually inserted. */
export function insertIgnore(sql: string, ...params: SqlParam[]): boolean {
  return run(sql, ...params).changes > 0;
}

/* ------------------------------------------------------------------ */
/* Settings                                                            */
/* ------------------------------------------------------------------ */

export const PAYMENT_THRESHOLD_KEY = 'payment_threshold';
export const DEFAULT_PAYMENT_THRESHOLD = 2;

export function getSetting(key: string, fallback: string): string {
  const row = one<{ value: string }>('SELECT value FROM settings WHERE key = ?', key);
  return row?.value ?? fallback;
}

export function setSetting(key: string, value: string): void {
  run(
    'INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value',
    key,
    value,
  );
}

export function getPaymentThreshold(): number {
  const raw = getSetting(PAYMENT_THRESHOLD_KEY, String(DEFAULT_PAYMENT_THRESHOLD));
  const parsed = Number.parseInt(raw, 10);
  return Number.isFinite(parsed) && parsed >= 0 ? parsed : DEFAULT_PAYMENT_THRESHOLD;
}

/** Applies env overrides (e.g. `PAYMENT_THRESHOLD`) once at boot. */
export function applyEnvOverrides(): void {
  if (config.paymentThresholdEnv !== null && Number.isFinite(config.paymentThresholdEnv)) {
    setSetting(PAYMENT_THRESHOLD_KEY, String(config.paymentThresholdEnv));
  } else {
    const row = one<{ value: string }>('SELECT value FROM settings WHERE key = ?', PAYMENT_THRESHOLD_KEY);
    if (!row) setSetting(PAYMENT_THRESHOLD_KEY, String(DEFAULT_PAYMENT_THRESHOLD));
  }
}

/** Removes the SQLite side-car files (used by the smoke test on a temp DB). */
export function removeDbFiles(): void {
  for (const suffix of ['', '-wal', '-shm']) {
    const file = `${config.dbPath}${suffix}`;
    try {
      fs.rmSync(file, { force: true });
    } catch {
      /* best effort */
    }
  }
  try {
    fs.rmSync(path.dirname(config.dbPath), { recursive: true, force: true });
  } catch {
    /* best effort */
  }
}
