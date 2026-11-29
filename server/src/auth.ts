import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import type { RequestHandler } from 'express';

import { config } from './config.js';
import { one } from './db.js';
import type { AuthUser, Role, User } from './types.js';

const BCRYPT_ROUNDS = 10;

export function hashPassword(password: string): string {
  return bcrypt.hashSync(password, BCRYPT_ROUNDS);
}

export function verifyPassword(password: string, hash: string): boolean {
  try {
    return bcrypt.compareSync(password, hash);
  } catch {
    return false;
  }
}

export function signToken(user: Pick<User, 'id' | 'email' | 'role'>): string {
  return jwt.sign(
    { sub: String(user.id), email: user.email, role: user.role },
    config.jwtSecret,
    { expiresIn: '30d', algorithm: 'HS256' },
  );
}

export function verifyToken(token: string): AuthUser | null {
  try {
    const payload = jwt.verify(token, config.jwtSecret, { algorithms: ['HS256'] }) as jwt.JwtPayload;
    const id = Number(payload.sub);
    if (!Number.isInteger(id)) return null;
    const role = payload.role as Role;
    if (role !== 'moderator' && role !== 'student' && role !== 'parent') return null;
    return { id, email: String(payload.email ?? ''), role };
  } catch {
    return null;
  }
}

/** 401 when the token is missing/invalid, otherwise populates `req.user`. */
export const requireAuth: RequestHandler = (req, res, next) => {
  const header = req.headers.authorization ?? '';
  const [scheme, token] = header.split(' ');
  if (!token || scheme.toLowerCase() !== 'bearer') {
    res.status(401).json({ error: 'Authentication required' });
    return;
  }
  const claims = verifyToken(token);
  if (!claims) {
    res.status(401).json({ error: 'Invalid or expired token' });
    return;
  }
  // Read the role from the DB so that role changes / archiving take effect at once.
  const row = one<{ id: number; email: string; role: Role; archived: number }>(
    'SELECT id, email, role, archived FROM users WHERE id = ?',
    claims.id,
  );
  if (!row || row.archived === 1) {
    res.status(401).json({ error: 'Account is not available' });
    return;
  }
  req.user = { id: row.id, email: row.email, role: row.role };
  next();
};

/** 403 when the authenticated role is not allowed. */
export function requireRole(...roles: Role[]): RequestHandler {
  return (req, res, next) => {
    if (!req.user) {
      res.status(401).json({ error: 'Authentication required' });
      return;
    }
    if (!roles.includes(req.user.role)) {
      res.status(403).json({ error: 'You are not allowed to perform this action' });
      return;
    }
    next();
  };
}
