import { Router } from 'express';

import { requireAuth, requireRole } from '../auth.js';
import { all, one, run } from '../db.js';
import { canViewStudent, findUserById, nowIso, visibleStudentIds } from '../helpers.js';
import { publicFileUrl } from '../config.js';
import {
  asEnum,
  asInt,
  asOptionalInt,
  asOptionalIsoDate,
  asOptionalString,
  asString,
  bodyOf,
  forbidden,
  HttpError,
  notFound,
} from '../http.js';
import { uploadImages } from '../multer.js';
import { createNotification } from '../notify.js';
import type { Homework, HomeworkPhoto, HomeworkStatus, Locale } from '../types.js';

export const homeworkRouter = Router();

const STATUSES: readonly HomeworkStatus[] = ['assigned', 'submitted', 'approved', 'rejected'];

interface HomeworkRow {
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

interface PhotoRow {
  id: number;
  homework_id: number;
  file_name: string;
  uploaded_at: string;
  url: string;
}

function toHomework(row: HomeworkRow): Homework {
  return {
    id: row.id,
    student_id: row.student_id,
    title: row.title,
    instructions: row.instructions ?? null,
    due_at: row.due_at ?? null,
    assigned_at: row.assigned_at,
    status: row.status,
    submitted_at: row.submitted_at ?? null,
    reviewed_at: row.reviewed_at ?? null,
    reviewer_note: row.reviewer_note ?? null,
    created_at: row.created_at,
  };
}

function toPhoto(row: PhotoRow): HomeworkPhoto {
  return {
    id: row.id,
    homework_id: row.homework_id,
    file_name: row.file_name,
    uploaded_at: row.uploaded_at,
    url: row.url,
  };
}

function findHomework(id: number): HomeworkRow | undefined {
  return one<HomeworkRow>('SELECT * FROM homework WHERE id = ?', id);
}

/** `GET /homework` */
homeworkRouter.get('/homework', requireAuth, (req, res) => {
  const actor = req.user!;
  const scope = visibleStudentIds(actor);

  const filters: string[] = [];
  const params: (string | number)[] = [];

  const studentIdParam = req.query.student_id;
  if (typeof studentIdParam === 'string' && studentIdParam !== '') {
    if (actor.role !== 'moderator') {
      throw forbidden('Only a moderator can filter homework by student_id');
    }
    const studentId = Number(studentIdParam);
    if (!Number.isInteger(studentId)) throw new HttpError(400, '"student_id" must be an integer');
    filters.push('student_id = ?');
    params.push(studentId);
  } else if (scope !== null) {
    if (scope.length === 0) {
      res.json({ homework: [] });
      return;
    }
    filters.push(`student_id IN (${scope.map(() => '?').join(', ')})`);
    params.push(...scope);
  }

  const statusParam = req.query.status;
  if (typeof statusParam === 'string' && statusParam !== '') {
    filters.push('status = ?');
    params.push(asEnum(statusParam, 'status', STATUSES));
  }

  const where = filters.length > 0 ? `WHERE ${filters.join(' AND ')}` : '';
  const rows = all<HomeworkRow>(
    `SELECT * FROM homework ${where} ORDER BY created_at DESC, id DESC`,
    ...params,
  );
  res.json({ homework: rows.map(toHomework) });
});

/** `GET /homework/:id` — owner student, linked parent or moderator. */
homeworkRouter.get('/homework/:id', requireAuth, (req, res) => {
  const id = Number(req.params.id);
  const row = findHomework(id);
  if (!row) throw notFound('Homework not found');
  if (!canViewStudent(req.user!, row.student_id)) {
    throw forbidden('You are not allowed to read this homework');
  }
  const photos = all<PhotoRow>(
    'SELECT * FROM homework_photos WHERE homework_id = ? ORDER BY id ASC',
    id,
  );
  res.json({ homework: toHomework(row), photos: photos.map(toPhoto) });
});

/** `POST /homework` — moderator only. */
homeworkRouter.post('/homework', requireAuth, requireRole('moderator'), (req, res) => {
  const body = bodyOf(req);
  const studentId = asInt(body.student_id, 'student_id');
  const student = findUserById(studentId);
  if (!student) throw new HttpError(400, 'student_id does not exist');
  if (student.role !== 'student') throw new HttpError(400, 'student_id must reference a student account');

  const title = asString(body.title, 'title');
  const instructions = asOptionalString(body.instructions, 'instructions');
  const dueAt = asOptionalIsoDate(body.due_at, 'due_at');

  const createdAt = nowIso();
  const result = run(
    'INSERT INTO homework (student_id, title, instructions, due_at, assigned_at, status, submitted_at, reviewed_at, reviewer_note, created_at) VALUES (?, ?, ?, ?, ?, ?, NULL, NULL, NULL, ?)',
    studentId,
    title,
    instructions,
    dueAt,
    createdAt,
    'assigned',
    createdAt,
  );

  const row = findHomework(result.lastInsertRowid)!;
  const locale: Locale = student.locale === 'en' ? 'en' : 'fr';
  createNotification(
    studentId,
    'homework_new',
    locale === 'fr' ? 'Nouveau devoir à rendre' : 'New homework to submit',
    locale === 'fr' ? `${title} — envoie une photo de ton travail.` : `${title} — upload a photo of your work.`,
    { homework_id: row.id },
  );

  res.status(201).json({ homework: toHomework(row) });
});

/** `PATCH /homework/:id` — moderator only. */
homeworkRouter.patch('/homework/:id', requireAuth, requireRole('moderator'), (req, res) => {
  const id = Number(req.params.id);
  const row = findHomework(id);
  if (!row) throw notFound('Homework not found');

  const body = bodyOf(req);
  const title = body.title === undefined ? undefined : asString(body.title, 'title');
  const instructions =
    body.instructions === undefined ? undefined : asOptionalString(body.instructions, 'instructions');
  const dueAt = body.due_at === undefined ? undefined : asOptionalIsoDate(body.due_at, 'due_at');
  const studentId =
    body.student_id === undefined || body.student_id === null
      ? undefined
      : asOptionalInt(body.student_id, 'student_id');

  if (title !== undefined) run('UPDATE homework SET title = ? WHERE id = ?', title, id);
  if (instructions !== undefined) {
    run('UPDATE homework SET instructions = ? WHERE id = ?', instructions, id);
  }
  if (dueAt !== undefined) run('UPDATE homework SET due_at = ? WHERE id = ?', dueAt, id);
  if (studentId !== undefined && studentId !== null) {
    const student = findUserById(studentId);
    if (!student) throw new HttpError(400, 'student_id does not exist');
    if (student.role !== 'student') {
      throw new HttpError(400, 'student_id must reference a student account');
    }
    run('UPDATE homework SET student_id = ? WHERE id = ?', studentId, id);
  }

  const updated = findHomework(id)!;
  res.json({ homework: toHomework(updated) });
});

/** `DELETE /homework/:id` — moderator only. */
homeworkRouter.delete('/homework/:id', requireAuth, requireRole('moderator'), (req, res) => {
  const id = Number(req.params.id);
  const row = findHomework(id);
  if (!row) throw notFound('Homework not found');
  run('DELETE FROM homework WHERE id = ?', id);
  res.json({ ok: true });
});

/** `POST /homework/:id/photos` — multipart, field name `file` (one or many). */
homeworkRouter.post(
  '/homework/:id/photos',
  requireAuth,
  uploadImages.array('file', 8),
  (req, res) => {
    const id = Number(req.params.id);
    const row = findHomework(id);
    if (!row) throw notFound('Homework not found');

    const actor = req.user!;
    if (actor.role !== 'moderator' && actor.id !== row.student_id) {
      throw forbidden('Only the student can upload photos for this homework');
    }

    const files = (req.files as Express.Multer.File[] | undefined) ?? [];
    if (files.length === 0) {
      throw new HttpError(400, 'At least one file is required (form field name: "file")');
    }

    const uploadedAt = nowIso();
    const photos: HomeworkPhoto[] = [];
    for (const file of files) {
      const url = publicFileUrl(file.filename, req);
      const result = run(
        'INSERT INTO homework_photos (homework_id, file_name, uploaded_at, url) VALUES (?, ?, ?, ?)',
        id,
        file.filename,
        uploadedAt,
        url,
      );
      photos.push({
        id: result.lastInsertRowid,
        homework_id: id,
        file_name: file.filename,
        uploaded_at: uploadedAt,
        url,
      });
    }

    // Submitting the work stops the daily reminder.
    run(
      "UPDATE homework SET status = 'submitted', submitted_at = ?, reviewed_at = NULL WHERE id = ?",
      uploadedAt,
      id,
    );

    res.status(201).json({ photos });
  },
);

/** `GET /homework/:id/photos` */
homeworkRouter.get('/homework/:id/photos', requireAuth, (req, res) => {
  const id = Number(req.params.id);
  const row = findHomework(id);
  if (!row) throw notFound('Homework not found');
  if (!canViewStudent(req.user!, row.student_id)) {
    throw forbidden('You are not allowed to read these photos');
  }
  const rows = all<PhotoRow>(
    'SELECT * FROM homework_photos WHERE homework_id = ? ORDER BY id ASC',
    id,
  );
  res.json({ photos: rows.map(toPhoto) });
});

/** `POST /homework/:id/review` — moderator only. */
homeworkRouter.post('/homework/:id/review', requireAuth, requireRole('moderator'), (req, res) => {
  const id = Number(req.params.id);
  const row = findHomework(id);
  if (!row) throw notFound('Homework not found');

  const body = bodyOf(req);
  const decision = asEnum(body.decision, 'decision', ['approve', 'reject'] as const);
  const note = asOptionalString(body.note, 'note');
  const reviewedAt = nowIso();

  run(
    'UPDATE homework SET status = ?, reviewed_at = ?, reviewer_note = ? WHERE id = ?',
    decision === 'approve' ? 'approved' : 'rejected',
    reviewedAt,
    note,
    id,
  );

  const student = findUserById(row.student_id);
  const locale: Locale = student?.locale === 'en' ? 'en' : 'fr';
  createNotification(
    row.student_id,
    'homework_reviewed',
    decision === 'approve'
      ? locale === 'fr'
        ? 'Devoir validé'
        : 'Homework approved'
      : locale === 'fr'
        ? 'Devoir à corriger'
        : 'Homework needs another try',
    decision === 'approve'
      ? locale === 'fr'
        ? `Ton devoir « ${row.title} » a été validé.`
        : `Your homework "${row.title}" was approved.`
      : locale === 'fr'
        ? `Ton devoir « ${row.title} » a été refusé. Envoie une nouvelle photo.${note ? ` ${note}` : ''}`
        : `Your homework "${row.title}" was rejected. Please upload a new photo.${note ? ` ${note}` : ''}`,
    { homework_id: id, decision },
  );

  const updated = findHomework(id)!;
  res.json({ homework: toHomework(updated) });
});
