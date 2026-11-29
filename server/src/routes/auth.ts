import { Router } from 'express';

import { requireAuth, signToken, verifyPassword } from '../auth.js';
import { findUserByEmail, findUserById, toUser } from '../helpers.js';
import { asString, bodyOf, HttpError } from '../http.js';

export const authRouter = Router();

authRouter.post('/auth/login', (req, res) => {
  const body = bodyOf(req);
  const email = asString(body.email, 'email');
  const password = asString(body.password, 'password');

  const user = findUserByEmail(email);
  if (!user || user.archived === 1 || !verifyPassword(password, user.password_hash)) {
    throw new HttpError(401, 'Invalid email or password');
  }

  res.json({ token: signToken(user), user: toUser(user) });
});

authRouter.get('/auth/me', requireAuth, (req, res) => {
  const user = findUserById(req.user!.id);
  if (!user) throw new HttpError(404, 'User not found');
  res.json({ user: toUser(user) });
});
