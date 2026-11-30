import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

import { hashPassword } from './auth.js';
import { config } from './config.js';
import { one, run } from './db.js';
import { findUserByEmail, nowIso } from './helpers.js';

export interface ModeratorInput {
  email: string;
  password: string;
  name: string;
}

export interface EnsureModeratorResult {
  created: boolean;
  id: number;
}

/**
 * Creates the first `moderator` account. Idempotent: an existing account with
 * the same email is left untouched.
 */
export function ensureModerator(input: ModeratorInput): EnsureModeratorResult {
  const existing = findUserByEmail(input.email);
  if (existing) return { created: false, id: existing.id };

  const result = run(
    'INSERT INTO users (email, password_hash, full_name, role, phone, locale, push_token, archived, created_at) VALUES (?, ?, ?, ?, NULL, ?, NULL, 0, ?)',
    input.email,
    hashPassword(input.password),
    input.name,
    'moderator',
    'fr',
    nowIso(),
  );
  return { created: true, id: result.lastInsertRowid };
}

/** URL-safe random password, used when the host cannot provide one. */
export function randomPassword(): string {
  return crypto.randomBytes(12).toString('base64url');
}

export interface BootModerator {
  email: string;
  /** The generated password, when one was generated. */
  password: string | null;
  created: boolean;
}

/**
 * Makes sure a moderator account exists on boot.
 *
 * Hosts without a shell — the Enzonic panel console only pipes stdin to the
 * running process, it is not a shell — cannot run `npm run bootstrap`, so the
 * first account is provisioned here instead.
 *
 * - `MODERATOR_EMAIL` / `MODERATOR_PASSWORD` / `MODERATOR_NAME` are used when
 *   the host provides them. Setting `MODERATOR_PASSWORD` again and restarting
 *   resets the password of that account.
 * - Without them a random password is generated, printed to the server log and
 *   written next to the database so the owner can read it once.
 */
export function ensureBootModerator(): BootModerator {
  const email = (process.env.MODERATOR_EMAIL ?? '').trim();
  const passwordEnv = (process.env.MODERATOR_PASSWORD ?? '').trim();
  const name = (process.env.MODERATOR_NAME ?? '').trim() || 'Tutor';

  if (email) {
    const existing = findUserByEmail(email);
    if (existing) {
      if (existing.role !== 'moderator') {
        run("UPDATE users SET role = 'moderator' WHERE id = ?", existing.id);
      }
      if (passwordEnv) {
        run('UPDATE users SET password_hash = ? WHERE id = ?', hashPassword(passwordEnv), existing.id);
        console.log(`[moderator] password for ${email} updated from the environment`);
      }
      return { email, password: null, created: false };
    }
  } else {
    // No email configured: keep the account we already have, if any.
    const existing = one<{ id: number; email: string }>(
      "SELECT id, email FROM users WHERE role = 'moderator' AND archived = 0 LIMIT 1",
    );
    if (existing) return { email: existing.email, password: null, created: false };
  }

  const targetEmail = email || 'tutor@tutortrack.local';
  const password = passwordEnv || randomPassword();
  const result = ensureModerator({ email: targetEmail, password, name });
  if (!result.created) return { email: targetEmail, password: null, created: false };

  if (!passwordEnv) {
    const note = [
      'TutorTrack — first moderator account',
      '',
      `email:    ${targetEmail}`,
      `password: ${password}`,
      '',
      'This file is written once, on the first boot of a fresh database.',
      'Set MODERATOR_EMAIL / MODERATOR_PASSWORD in the server environment and',
      'restart to change these credentials.',
    ].join('\n');
    try {
      fs.writeFileSync(path.join(path.dirname(config.dbPath), 'initial-moderator.txt'), note, 'utf8');
    } catch {
      /* best effort */
    }
    console.log(`[moderator] created ${targetEmail} with the generated password: ${password}`);
  } else {
    console.log(`[moderator] created ${targetEmail}`);
  }

  return { email: targetEmail, password: passwordEnv ? null : password, created: true };
}
