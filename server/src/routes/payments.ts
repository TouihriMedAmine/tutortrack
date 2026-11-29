import { Router } from 'express';

import { requireAuth, requireRole } from '../auth.js';
import { all, one, run } from '../db.js';
import { computeBalance, findUserById, nowIso, visibleStudentIds } from '../helpers.js';
import {
  asEnum,
  asInt,
  asIsoDate,
  asOptionalInt,
  asOptionalIsoDate,
  asOptionalString,
  bodyOf,
  forbidden,
  HttpError,
  notFound,
} from '../http.js';
import type { Payment, PaymentMethod } from '../types.js';

export const paymentsRouter = Router();

const METHODS: readonly PaymentMethod[] = ['cash', 'transfer', 'other'];

interface PaymentRow {
  id: number;
  student_id: number;
  amount_cents: number;
  sessions_count: number;
  paid_at: string;
  method: PaymentMethod;
  note: string | null;
  created_at: string;
}

function toPayment(row: PaymentRow): Payment {
  return {
    id: row.id,
    student_id: row.student_id,
    amount_cents: row.amount_cents,
    sessions_count: row.sessions_count,
    paid_at: row.paid_at,
    method: row.method,
    note: row.note ?? null,
    created_at: row.created_at,
  };
}

/** `GET /payments` */
paymentsRouter.get('/payments', requireAuth, (req, res) => {
  const actor = req.user!;
  const scope = visibleStudentIds(actor);

  const filters: string[] = [];
  const params: (string | number)[] = [];

  const studentIdParam = req.query.student_id;
  if (typeof studentIdParam === 'string' && studentIdParam !== '') {
    const studentId = Number(studentIdParam);
    if (!Number.isInteger(studentId)) throw new HttpError(400, '"student_id" must be an integer');
    if (scope !== null && !scope.includes(studentId)) {
      throw forbidden('You are not allowed to read the payments of this student');
    }
    filters.push('student_id = ?');
    params.push(studentId);
  } else if (scope !== null) {
    if (scope.length === 0) {
      res.json({ payments: [] });
      return;
    }
    filters.push(`student_id IN (${scope.map(() => '?').join(', ')})`);
    params.push(...scope);
  }

  const where = filters.length > 0 ? `WHERE ${filters.join(' AND ')}` : '';
  const rows = all<PaymentRow>(
    `SELECT * FROM payments ${where} ORDER BY paid_at DESC, id DESC`,
    ...params,
  );
  res.json({ payments: rows.map(toPayment) });
});

/** `POST /payments` — moderator only. */
paymentsRouter.post('/payments', requireAuth, requireRole('moderator'), (req, res) => {
  const body = bodyOf(req);
  const studentId = asInt(body.student_id, 'student_id');
  const student = findUserById(studentId);
  if (!student) throw new HttpError(400, 'student_id does not exist');
  if (student.role !== 'student') throw new HttpError(400, 'student_id must reference a student account');

  const amountCents = asInt(body.amount_cents, 'amount_cents');
  const sessionsCount = asInt(body.sessions_count, 'sessions_count');
  if (amountCents < 0) throw new HttpError(400, '"amount_cents" must not be negative');
  if (sessionsCount < 0) throw new HttpError(400, '"sessions_count" must not be negative');

  const paidAt =
    body.paid_at === undefined || body.paid_at === null
      ? nowIso()
      : asIsoDate(body.paid_at, 'paid_at');
  const method =
    body.method === undefined || body.method === null ? 'cash' : asEnum(body.method, 'method', METHODS);
  const note = asOptionalString(body.note, 'note');

  const result = run(
    'INSERT INTO payments (student_id, amount_cents, sessions_count, paid_at, method, note, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)',
    studentId,
    amountCents,
    sessionsCount,
    paidAt,
    method,
    note,
    nowIso(),
  );
  const row = one<PaymentRow>('SELECT * FROM payments WHERE id = ?', result.lastInsertRowid)!;
  res.status(201).json({ payment: toPayment(row) });
});

/** `DELETE /payments/:id` — moderator only. */
paymentsRouter.delete('/payments/:id', requireAuth, requireRole('moderator'), (req, res) => {
  const id = Number(req.params.id);
  const row = one<PaymentRow>('SELECT * FROM payments WHERE id = ?', id);
  if (!row) throw notFound('Payment not found');
  run('DELETE FROM payments WHERE id = ?', id);
  res.json({ ok: true });
});

/** `GET /students/:id/balance` */
paymentsRouter.get('/students/:id/balance', requireAuth, (req, res) => {
  const actor = req.user!;
  const studentId = Number(req.params.id);
  if (!Number.isInteger(studentId)) throw notFound('Student not found');

  const student = findUserById(studentId);
  if (!student) throw notFound('Student not found');

  const scope = visibleStudentIds(actor);
  if (scope !== null && !scope.includes(studentId)) {
    throw forbidden('You are not allowed to read the balance of this student');
  }

  res.json({ balance: computeBalance(studentId) });
});
