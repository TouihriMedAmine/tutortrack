import { Router, type RequestHandler } from 'express';

import { hashPassword, requireAuth, requireRole } from '../auth.js';
import { all, one, run } from '../db.js';
import {
  findUserByEmail,
  findUserById,
  nowIso,
  parentIdsOf,
  studentIdsOf,
  toUser,
  type UserRow,
} from '../helpers.js';
import {
  asEnum,
  asOptionalString,
  asString,
  bodyOf,
  conflict,
  forbidden,
  HttpError,
  notFound,
} from '../http.js';
import type { Role, UserWithParents } from '../types.js';

export const usersRouter = Router();

const ROLES: readonly Role[] = ['moderator', 'student', 'parent'];

/**
 * `PATCH /users/me` (also accepted as `POST /users/me`) — update my own profile.
 */
const updateMyProfile: RequestHandler = (req, res) => {
  const body = bodyOf(req);
  const user = findUserById(req.user!.id);
  if (!user) throw notFound('User not found');

  const fullName = body.full_name === undefined ? undefined : asString(body.full_name, 'full_name');
  const phone = body.phone === undefined ? undefined : asOptionalString(body.phone, 'phone');
  const locale =
    body.locale === undefined ? undefined : asEnum(body.locale, 'locale', ['fr', 'en'] as const);
  const pushToken =
    body.push_token === undefined ? undefined : asOptionalString(body.push_token, 'push_token');
  const password =
    body.password === undefined ? undefined : asString(body.password, 'password');

  if (fullName !== undefined) run('UPDATE users SET full_name = ? WHERE id = ?', fullName, user.id);
  if (phone !== undefined) run('UPDATE users SET phone = ? WHERE id = ?', phone, user.id);
  if (locale !== undefined) run('UPDATE users SET locale = ? WHERE id = ?', locale, user.id);
  if (pushToken !== undefined) run('UPDATE users SET push_token = ? WHERE id = ?', pushToken, user.id);
  if (password !== undefined) {
    run('UPDATE users SET password_hash = ? WHERE id = ?', hashPassword(password), user.id);
  }

  const updated = findUserById(user.id)!;
  res.json({ user: toUser(updated) });
};

usersRouter.patch('/users/me', requireAuth, updateMyProfile);
usersRouter.post('/users/me', requireAuth, updateMyProfile);

/** `GET /users` — moderator only. */
usersRouter.get('/users', requireAuth, requireRole('moderator'), (req, res) => {
  const roleParam = req.query.role;
  let role: Role | undefined;
  if (typeof roleParam === 'string' && roleParam !== '') {
    role = asEnum(roleParam, 'role', ROLES);
  }

  const rows = role
    ? all<UserRow>('SELECT * FROM users WHERE role = ? AND archived = 0 ORDER BY id', role)
    : all<UserRow>('SELECT * FROM users WHERE archived = 0 ORDER BY id');

  const users: UserWithParents[] = rows.map((row) => {
    const user: UserWithParents = toUser(row);
    if (row.role === 'student') {
      user.parent_ids = parentIdsOf(row.id);
    }
    return user;
  });

  res.json({ users });
});

/**
 * `GET /users/:id` — readable by a moderator, by the user themselves, by any
 * parent linked to that user and by any child linked to that user.
 */
usersRouter.get('/users/:id', requireAuth, (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id)) throw notFound('User not found');
  const row = findUserById(id);
  if (!row) throw notFound('User not found');

  const actor = req.user!;
  const allowed =
    actor.role === 'moderator' ||
    actor.id === id ||
    // the actor is a parent of this student
    studentIdsOf(actor.id).includes(id) ||
    // the actor is a child of this parent
    parentIdsOf(actor.id).includes(id);
  if (!allowed) throw forbidden('You are not allowed to read this user');

  res.json({
    user: toUser(row),
    parent_ids: parentIdsOf(id),
    student_ids: studentIdsOf(id),
  });
});

/** `POST /users` — moderator only. */
usersRouter.post('/users', requireAuth, requireRole('moderator'), (req, res) => {
  const body = bodyOf(req);
  const email = asString(body.email, 'email');
  const password = asString(body.password, 'password');
  const fullName = asString(body.full_name, 'full_name');
  const role = asEnum(body.role, 'role', ROLES);
  const phone = asOptionalString(body.phone, 'phone');

  if (findUserByEmail(email)) throw conflict('A user with this email already exists');

  const parentId =
    body.parent_id === undefined || body.parent_id === null
      ? null
      : Number(body.parent_id);
  if (parentId !== null) {
    if (!Number.isInteger(parentId)) throw new HttpError(400, '"parent_id" must be an integer');
    const parent = findUserById(parentId);
    if (!parent) throw new HttpError(400, 'The parent_id does not exist');
    if (parent.role !== 'parent') throw new HttpError(400, 'parent_id must reference a parent account');
  }

  const result = run(
    'INSERT INTO users (email, password_hash, full_name, role, phone, locale, push_token, archived, created_at) VALUES (?, ?, ?, ?, ?, ?, NULL, 0, ?)',
    email,
    hashPassword(password),
    fullName,
    role,
    phone,
    'fr',
    nowIso(),
  );

  if (parentId !== null) {
    run(
      'INSERT OR IGNORE INTO parent_student_links (parent_id, student_id, created_at) VALUES (?, ?, ?)',
      parentId,
      result.lastInsertRowid,
      nowIso(),
    );
  }

  const created = findUserById(result.lastInsertRowid)!;
  res.status(201).json({ user: toUser(created) });
});

/** `PATCH /users/:id` — moderator only. */
usersRouter.patch('/users/:id', requireAuth, requireRole('moderator'), (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id)) throw notFound('User not found');
  const user = findUserById(id);
  if (!user) throw notFound('User not found');

  const body = bodyOf(req);
  const fullName = body.full_name === undefined ? undefined : asString(body.full_name, 'full_name');
  const phone = body.phone === undefined ? undefined : asOptionalString(body.phone, 'phone');
  const role = body.role === undefined ? undefined : asEnum(body.role, 'role', ROLES);
  const password = body.password === undefined ? undefined : asString(body.password, 'password');
  const archived =
    body.archived === undefined
      ? undefined
      : body.archived === true || body.archived === 1 || body.archived === 'true';

  if (fullName !== undefined) run('UPDATE users SET full_name = ? WHERE id = ?', fullName, id);
  if (phone !== undefined) run('UPDATE users SET phone = ? WHERE id = ?', phone, id);
  if (role !== undefined) {
    if (role !== 'moderator' && user.role === 'moderator' && countActiveModerators() <= 1) {
      throw forbidden('Cannot demote the last moderator');
    }
    run('UPDATE users SET role = ? WHERE id = ?', role, id);
  }
  if (password !== undefined) {
    run('UPDATE users SET password_hash = ? WHERE id = ?', hashPassword(password), id);
  }
  if (archived !== undefined) {
    if (archived && user.role === 'moderator' && countActiveModerators() <= 1) {
      throw forbidden('Cannot archive the last moderator');
    }
    run('UPDATE users SET archived = ? WHERE id = ?', archived ? 1 : 0, id);
  }

  const updated = findUserById(id)!;
  res.json({ user: toUser(updated) });
});

/** `DELETE /users/:id` — archive (soft delete). */
usersRouter.delete('/users/:id', requireAuth, requireRole('moderator'), (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id)) throw notFound('User not found');
  const user = findUserById(id);
  if (!user) throw notFound('User not found');

  if (user.role === 'moderator' && countActiveModerators() <= 1) {
    throw forbidden('Cannot archive the last moderator');
  }

  run('UPDATE users SET archived = 1 WHERE id = ?', id);
  res.json({ ok: true });
});

function countActiveModerators(): number {
  const row = one<{ count: number }>(
    "SELECT COUNT(*) AS count FROM users WHERE role = 'moderator' AND archived = 0",
  );
  return Number(row?.count ?? 0);
}
