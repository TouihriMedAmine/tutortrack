import { Router } from 'express';

import { requireAuth, requireRole } from '../auth.js';
import { all, one, run } from '../db.js';
import { findUserById, nowIso, visibleStudentIds } from '../helpers.js';
import {
  asEnum,
  asInt,
  asIsoDate,
  asOptionalInt,
  asOptionalString,
  asOptionalIsoDate,
  bodyOf,
  forbidden,
  HttpError,
  notFound,
} from '../http.js';
import type { Session, SessionStatus } from '../types.js';

export const sessionsRouter = Router();

const STATUSES: readonly SessionStatus[] = ['planned', 'done', 'cancelled'];

interface SessionRow {
  id: number;
  student_id: number;
  subject: string;
  scheduled_at: string;
  duration_min: number;
  status: SessionStatus;
  notes: string | null;
  created_at: string;
}

function toSession(row: SessionRow): Session {
  return {
    id: row.id,
    student_id: row.student_id,
    subject: row.subject,
    scheduled_at: row.scheduled_at,
    duration_min: row.duration_min,
    status: row.status,
    notes: row.notes ?? null,
    created_at: row.created_at,
  };
}

/** `GET /sessions` */
sessionsRouter.get('/sessions', requireAuth, (req, res) => {
  const actor = req.user!;
  const scope = visibleStudentIds(actor);

  const filters: string[] = [];
  const params: (string | number)[] = [];

  const studentIdParam = req.query.student_id;
  if (typeof studentIdParam === 'string' && studentIdParam !== '') {
    if (actor.role !== 'moderator') {
      throw forbidden('Only a moderator can filter sessions by student_id');
    }
    const studentId = Number(studentIdParam);
    if (!Number.isInteger(studentId)) throw new HttpError(400, '"student_id" must be an integer');
    filters.push('student_id = ?');
    params.push(studentId);
  } else if (scope !== null) {
    if (scope.length === 0) {
      res.json({ sessions: [] });
      return;
    }
    filters.push(`student_id IN (${scope.map(() => '?').join(', ')})`);
    params.push(...scope);
  }

  const from = req.query.from;
  if (typeof from === 'string' && from !== '') {
    filters.push('scheduled_at >= ?');
    params.push(asIsoDate(from, 'from'));
  }
  const to = req.query.to;
  if (typeof to === 'string' && to !== '') {
    filters.push('scheduled_at <= ?');
    params.push(asIsoDate(to, 'to'));
  }

  const where = filters.length > 0 ? `WHERE ${filters.join(' AND ')}` : '';
  const rows = all<SessionRow>(
    `SELECT * FROM sessions ${where} ORDER BY scheduled_at ASC, id ASC`,
    ...params,
  );
  res.json({ sessions: rows.map(toSession) });
});

/** `POST /sessions` — moderator only. */
sessionsRouter.post('/sessions', requireAuth, requireRole('moderator'), (req, res) => {
  const body = bodyOf(req);
  const studentId = asInt(body.student_id, 'student_id');
  const student = findUserById(studentId);
  if (!student) throw new HttpError(400, 'student_id does not exist');
  if (student.role !== 'student') throw new HttpError(400, 'student_id must reference a student account');

  const subject = asOptionalString(body.subject, 'subject');
  if (!subject) throw new HttpError(400, '"subject" is required');
  const scheduledAt = asIsoDate(body.scheduled_at, 'scheduled_at');
  const durationMin = asOptionalInt(body.duration_min, 'duration_min') ?? 60;
  if (durationMin < 0) throw new HttpError(400, '"duration_min" must be positive');
  const status =
    body.status === undefined ? 'planned' : asEnum(body.status, 'status', STATUSES);
  const notes = asOptionalString(body.notes, 'notes');

  const result = run(
    'INSERT INTO sessions (student_id, subject, scheduled_at, duration_min, status, notes, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)',
    studentId,
    subject,
    scheduledAt,
    durationMin,
    status,
    notes,
    nowIso(),
  );
  const row = one<SessionRow>('SELECT * FROM sessions WHERE id = ?', result.lastInsertRowid)!;
  res.status(201).json({ session: toSession(row) });
});

/** `PATCH /sessions/:id` — moderator only. */
sessionsRouter.patch('/sessions/:id', requireAuth, requireRole('moderator'), (req, res) => {
  const id = Number(req.params.id);
  const row = one<SessionRow>('SELECT * FROM sessions WHERE id = ?', id);
  if (!row) throw notFound('Session not found');

  const body = bodyOf(req);
  const subject = body.subject === undefined ? undefined : asOptionalString(body.subject, 'subject');
  const scheduledAt =
    body.scheduled_at === undefined ? undefined : asIsoDate(body.scheduled_at, 'scheduled_at');
  const durationMin =
    body.duration_min === undefined ? undefined : asOptionalInt(body.duration_min, 'duration_min');
  const status = body.status === undefined ? undefined : asEnum(body.status, 'status', STATUSES);
  const notes = body.notes === undefined ? undefined : asOptionalString(body.notes, 'notes');

  if (subject !== undefined) run('UPDATE sessions SET subject = ? WHERE id = ?', subject, id);
  if (scheduledAt !== undefined) {
    run('UPDATE sessions SET scheduled_at = ? WHERE id = ?', scheduledAt, id);
  }
  if (durationMin !== undefined) {
    run('UPDATE sessions SET duration_min = ? WHERE id = ?', durationMin, id);
  }
  if (status !== undefined) run('UPDATE sessions SET status = ? WHERE id = ?', status, id);
  if (notes !== undefined) run('UPDATE sessions SET notes = ? WHERE id = ?', notes, id);

  const updated = one<SessionRow>('SELECT * FROM sessions WHERE id = ?', id)!;
  res.json({ session: toSession(updated) });
});

/** `DELETE /sessions/:id` — moderator only. */
sessionsRouter.delete('/sessions/:id', requireAuth, requireRole('moderator'), (req, res) => {
  const id = Number(req.params.id);
  const row = one<SessionRow>('SELECT * FROM sessions WHERE id = ?', id);
  if (!row) throw notFound('Session not found');
  run('DELETE FROM sessions WHERE id = ?', id);
  res.json({ ok: true });
});
