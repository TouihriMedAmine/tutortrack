import { Router } from 'express';

import { requireAuth, requireRole } from '../auth.js';
import { all, one, run } from '../db.js';
import { findUserById, nowIso } from '../helpers.js';
import { asInt, bodyOf, HttpError, notFound } from '../http.js';

export const linksRouter = Router();

/** `POST /links` — moderator only. */
linksRouter.post('/links', requireAuth, requireRole('moderator'), (req, res) => {
  const body = bodyOf(req);
  const parentId = asInt(body.parent_id, 'parent_id');
  const studentId = asInt(body.student_id, 'student_id');

  const parent = findUserById(parentId);
  if (!parent) throw new HttpError(400, 'parent_id does not exist');
  if (parent.role !== 'parent') throw new HttpError(400, 'parent_id must reference a parent account');

  const student = findUserById(studentId);
  if (!student) throw new HttpError(400, 'student_id does not exist');
  if (student.role !== 'student') throw new HttpError(400, 'student_id must reference a student account');

  run(
    'INSERT OR IGNORE INTO parent_student_links (parent_id, student_id, created_at) VALUES (?, ?, ?)',
    parentId,
    studentId,
    nowIso(),
  );

  const link = one<{ id: number; parent_id: number; student_id: number }>(
    'SELECT id, parent_id, student_id FROM parent_student_links WHERE parent_id = ? AND student_id = ?',
    parentId,
    studentId,
  );

  res.status(201).json({ link });
});

/** `DELETE /links/:id` — moderator only. */
linksRouter.delete('/links/:id', requireAuth, requireRole('moderator'), (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id)) throw notFound('Link not found');
  const existing = all<{ id: number }>('SELECT id FROM parent_student_links WHERE id = ?', id);
  if (existing.length === 0) throw notFound('Link not found');
  run('DELETE FROM parent_student_links WHERE id = ?', id);
  res.json({ ok: true });
});
