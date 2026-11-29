/**
 * End-to-end smoke test — fully offline (no network calls, temp SQLite file,
 * ephemeral port). Exits non-zero on the first failed assertion.
 *
 *   npm run smoke
 */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import type { AddressInfo } from 'node:net';

const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'tutortrack-smoke-'));

process.env.DB_PATH = path.join(tmpDir, 'smoke.db');
process.env.JWT_SECRET = 'smoke-test-secret';
process.env.TZ = process.env.TZ ?? 'Africa/Casablanca';
delete process.env.PUBLIC_BASE_URL;

// The app must be imported *after* the environment is prepared.
const { createApp } = await import('../app.js');
const { ensureModerator } = await import('./bootstrap.js');
const { db } = await import('../db.js');
const { config } = await import('../config.js');

const PNG_1X1 = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==',
  'base64',
);

const uploadedFiles = new Set<string>();

interface ApiResponse {
  status: number;
  json: Record<string, unknown>;
}

async function call(
  pathname: string,
  options: { method?: string; token?: string; body?: unknown; form?: FormData } = {},
): Promise<ApiResponse> {
  const headers: Record<string, string> = {};
  if (options.token) headers.Authorization = `Bearer ${options.token}`;

  let body: NonNullable<RequestInit['body']> | undefined;
  if (options.form) {
    body = options.form;
  } else if (options.body !== undefined) {
    headers['Content-Type'] = 'application/json';
    body = JSON.stringify(options.body);
  }

  const response = await fetch(`${baseUrl}${pathname}`, {
    method: options.method ?? 'GET',
    headers,
    body,
  });
  const text = await response.text();
  let json: Record<string, unknown> = {};
  try {
    json = text ? (JSON.parse(text) as Record<string, unknown>) : {};
  } catch {
    json = { raw: text };
  }
  return { status: response.status, json };
}

function trackUpload(url: string): void {
  const name = new URL(url).pathname.split('/').pop();
  if (name) uploadedFiles.add(name);
}

let baseUrl = '';

async function run(): Promise<void> {
  const app = createApp();
  const server = app.listen(0, '127.0.0.1');
  await new Promise<void>((resolve) => server.once('listening', () => resolve()));
  const { port } = server.address() as AddressInfo;
  baseUrl = `http://127.0.0.1:${port}`;

  try {
    // ---------------------------------------------------------------- health
    const health = await call('/health');
    assert.equal(health.status, 200, 'GET /health must answer 200');
    assert.equal(health.json.ok, true, 'GET /health must report ok:true');
    console.log('✓ GET /health');

    // -------------------------------------------------------- first moderator
    const moderator = ensureModerator({
      email: 'moderator@tutortrack.local',
      password: 'moderator-pass',
      name: 'The Tutor',
    });
    assert.equal(moderator.created, true, 'the bootstrap moderator must be created');
    const moderatorId = moderator.id;

    const login = await call('/auth/login', {
      method: 'POST',
      body: { email: 'moderator@tutortrack.local', password: 'moderator-pass' },
    });
    assert.equal(login.status, 200, 'POST /auth/login must answer 200');
    const moderatorToken = String((login.json as { token: string }).token);
    assert.ok(moderatorToken.length > 20, 'a JWT must be returned');

    const me = await call('/auth/me', { token: moderatorToken });
    assert.equal(me.status, 200, 'GET /auth/me must answer 200');
    assert.equal(
      (me.json as { user: { email: string } }).user.email,
      'moderator@tutortrack.local',
      'the token must identify the moderator',
    );
    console.log('✓ POST /auth/login + GET /auth/me');

    // -------------------------------------------------------------- accounts
    const createdModerator = await call('/users', {
      method: 'POST',
      token: moderatorToken,
      body: {
        email: 'moderator2@tutortrack.local',
        password: 'moderator2-pass',
        full_name: 'Second Tutor',
        role: 'moderator',
      },
    });
    assert.equal(createdModerator.status, 201, 'POST /users must answer 201');
    const secondModeratorId = (createdModerator.json as { user: { id: number } }).user.id;

    const parent = await call('/users', {
      method: 'POST',
      token: moderatorToken,
      body: {
        email: 'parent@tutortrack.local',
        password: 'parent-pass',
        full_name: 'Parent',
        role: 'parent',
        phone: '0600000000',
      },
    });
    assert.equal(parent.status, 201, 'POST /users (parent) must answer 201');
    const parentId = (parent.json as { user: { id: number } }).user.id;

    const parentLogin = await call('/auth/login', {
      method: 'POST',
      body: { email: 'parent@tutortrack.local', password: 'parent-pass' },
    });
    assert.equal(parentLogin.status, 200, 'the parent must be able to log in');
    const parentToken = String((parentLogin.json as { token: string }).token);

    const student = await call('/users', {
      method: 'POST',
      token: moderatorToken,
      body: {
        email: 'student@tutortrack.local',
        password: 'student-pass',
        full_name: 'Student',
        role: 'student',
      },
    });
    assert.equal(student.status, 201, 'POST /users (student) must answer 201');
    const studentId = (student.json as { user: { id: number } }).user.id;

    const otherStudent = await call('/users', {
      method: 'POST',
      token: moderatorToken,
      body: {
        email: 'student2@tutortrack.local',
        password: 'student2-pass',
        full_name: 'Other Student',
        role: 'student',
      },
    });
    assert.equal(otherStudent.status, 201, 'POST /users (second student) must answer 201');
    const otherStudentId = (otherStudent.json as { user: { id: number } }).user.id;

    // ------------------------------------------------------------- parent link
    const link = await call('/links', {
      method: 'POST',
      token: moderatorToken,
      body: { parent_id: parentId, student_id: studentId },
    });
    assert.equal(link.status, 201, 'POST /links must answer 201');
    assert.equal(
      (link.json as { link: { parent_id: number; student_id: number } }).link.student_id,
      studentId,
      'the link must point to the student',
    );
    console.log('✓ POST /users + POST /links');

    // -------------------------------------------------------- student login
    const studentLogin = await call('/auth/login', {
      method: 'POST',
      body: { email: 'student@tutortrack.local', password: 'student-pass' },
    });
    assert.equal(studentLogin.status, 200, 'the student must be able to log in');
    const studentToken = String((studentLogin.json as { token: string }).token);

    const otherLogin = await call('/auth/login', {
      method: 'POST',
      body: { email: 'student2@tutortrack.local', password: 'student2-pass' },
    });
    const otherStudentToken = String((otherLogin.json as { token: string }).token);

    // ------------------------------------------------------ sessions & payment
    const session = await call('/sessions', {
      method: 'POST',
      token: moderatorToken,
      body: {
        student_id: studentId,
        subject: 'Maths',
        scheduled_at: new Date('2026-01-05T17:00:00.000Z').toISOString(),
        duration_min: 60,
        status: 'done',
      },
    });
    assert.equal(session.status, 201, 'POST /sessions must answer 201');

    const payment = await call('/payments', {
      method: 'POST',
      token: moderatorToken,
      body: {
        student_id: studentId,
        amount_cents: 500000,
        sessions_count: 10,
        method: 'cash',
      },
    });
    assert.equal(payment.status, 201, 'POST /payments must answer 201');

    const balance = await call(`/students/${studentId}/balance`, { token: moderatorToken });
    assert.equal(balance.status, 200, 'GET /students/:id/balance must answer 200');
    const balanceBody = (balance.json as { balance: Record<string, number> }).balance;
    assert.equal(balanceBody.bought, 10, 'bought must be 10');
    assert.equal(balanceBody.used, 1, 'used must be 1');
    assert.equal(balanceBody.remaining, 9, 'remaining must be 9');
    assert.equal(balanceBody.amount_cents_paid, 500000, 'amount_cents_paid must be 500000');
    assert.equal(balanceBody.threshold, 2, 'threshold must default to 2');
    console.log('✓ POST /sessions + POST /payments + GET /students/:id/balance');

    // The student may read their own balance, another student may not.
    const ownBalance = await call(`/students/${studentId}/balance`, { token: studentToken });
    assert.equal(ownBalance.status, 200, 'a student must read their own balance');
    const foreignBalance = await call(`/students/${studentId}/balance`, { token: otherStudentToken });
    assert.equal(foreignBalance.status, 403, 'a student must not read another balance');
    console.log('✓ ownership rules on the balance');

    // ------------------------------------------------------------- homework
    const homework = await call('/homework', {
      method: 'POST',
      token: moderatorToken,
      body: {
        student_id: studentId,
        title: 'Exercise 3',
        instructions: 'Page 12',
        due_at: new Date('2026-01-10T23:59:00.000Z').toISOString(),
      },
    });
    assert.equal(homework.status, 201, 'POST /homework must answer 201');
    const homeworkId = (homework.json as { homework: { id: number } }).homework.id;

    const notifications = await call('/notifications', { token: studentToken });
    assert.equal(notifications.status, 200, 'GET /notifications must answer 200');
    const notificationList = (notifications.json as { notifications: { kind: string }[] }).notifications;
    assert.ok(
      notificationList.some((item) => item.kind === 'homework_new'),
      'a homework_new notification must exist for the student',
    );

    const form = new FormData();
    form.append('file', new Blob([PNG_1X1], { type: 'image/png' }), 'homework.png');
    const upload = await call(`/homework/${homeworkId}/photos`, {
      method: 'POST',
      token: studentToken,
      form,
    });
    assert.equal(upload.status, 201, 'POST /homework/:id/photos must answer 201');
    const photos = (upload.json as { photos: { url: string }[] }).photos;
    assert.equal(photos.length, 1, 'one photo must be stored');
    assert.match(photos[0].url, /^https?:\/\/.+\/uploads\/.+$/, 'the photo URL must be absolute');
    trackUpload(photos[0].url);

    const afterUpload = await call(`/homework/${homeworkId}`, { token: studentToken });
    assert.equal(afterUpload.status, 200, 'GET /homework/:id must answer 200');
    assert.equal(
      (afterUpload.json as { homework: { status: string } }).homework.status,
      'submitted',
      'the homework status must become "submitted"',
    );
    assert.equal(
      (afterUpload.json as { photos: unknown[] }).photos.length,
      1,
      'GET /homework/:id must return the uploaded photos',
    );

    const review = await call(`/homework/${homeworkId}/review`, {
      method: 'POST',
      token: moderatorToken,
      body: { decision: 'approve', note: 'Bien joué' },
    });
    assert.equal(review.status, 200, 'POST /homework/:id/review must answer 200');
    assert.equal(
      (review.json as { homework: { status: string } }).homework.status,
      'approved',
      'the homework status must become "approved"',
    );
    console.log('✓ POST /homework + photo upload + review');

    const afterReview = await call('/notifications', { token: studentToken });
    const reviewedNotifications = (
      afterReview.json as { notifications: { kind: string }[] }
    ).notifications;
    assert.ok(
      reviewedNotifications.some((item) => item.kind === 'homework_reviewed'),
      'a homework_reviewed notification must exist for the student',
    );

    const unread = await call('/notifications/unread-count', { token: studentToken });
    assert.equal(unread.status, 200, 'GET /notifications/unread-count must answer 200');
    assert.ok(
      Number((unread.json as { count: number }).count) >= 2,
      'the student must have unread notifications',
    );

    // ------------------------------------------------------------- uploads
    const uploadForm = new FormData();
    uploadForm.append('file', new Blob([PNG_1X1], { type: 'image/png' }), 'note.png');
    const plainUpload = await call('/upload', {
      method: 'POST',
      token: moderatorToken,
      form: uploadForm,
    });
    assert.equal(plainUpload.status, 201, 'POST /upload must answer 201');
    assert.match(
      String((plainUpload.json as { url: string }).url),
      /^https?:\/\/.+\/uploads\/.+$/,
      'the upload URL must be absolute',
    );
    trackUpload(String((plainUpload.json as { url: string }).url));
    console.log('✓ notifications (review + unread count) + POST /upload');

    // ------------------------------------------- the last moderator is protected
    const archiveSecond = await call(`/users/${secondModeratorId}`, {
      method: 'DELETE',
      token: moderatorToken,
    });
    assert.equal(archiveSecond.status, 200, 'archiving a moderator must answer 200');

    const archiveLast = await call(`/users/${moderatorId}`, {
      method: 'DELETE',
      token: moderatorToken,
    });
    assert.equal(archiveLast.status, 403, 'archiving the last moderator must answer 403');
    console.log('✓ the last moderator cannot be archived');

    // --------------------------------------------------------- access control
    const foreignHomework = await call(`/homework/${homeworkId}`, { token: otherStudentToken });
    assert.equal(foreignHomework.status, 403, 'a student must not read another student homework');

    const foreignPhotos = await call(`/homework/${homeworkId}/photos`, { token: otherStudentToken });
    assert.equal(foreignPhotos.status, 403, 'a student must not read another student photos');

    const anonymous = await call('/sessions');
    assert.equal(anonymous.status, 401, 'an anonymous request must answer 401');

    const badToken = await call('/sessions', { token: 'not-a-real-token' });
    assert.equal(badToken.status, 401, 'an invalid token must answer 401');

    const parentScope = await call('/homework?scope=mine', { token: parentToken });
    assert.equal(parentScope.status, 200, 'a parent must read the homework of their children');
    assert.equal(
      (parentScope.json as { homework: unknown[] }).homework.length,
      1,
      'the parent must see exactly one homework',
    );

    const studentScope = await call('/homework?scope=mine', { token: studentToken });
    assert.equal(studentScope.status, 200, 'a student must read their own homework');
    assert.equal(
      (studentScope.json as { homework: unknown[] }).homework.length,
      1,
      'the student must see exactly one homework',
    );

    const studentSessions = await call('/sessions?mine=true', { token: studentToken });
    assert.equal(studentSessions.status, 200, 'GET /sessions?mine=true must answer 200');
    assert.equal(
      (studentSessions.json as { sessions: unknown[] }).sessions.length,
      1,
      'the student must see exactly one session',
    );
    console.log('✓ access control (401 / 403 / scopes)');

    // ------------------------------------------------- profile & linked users
    const profile = await call('/users/me', {
      method: 'POST',
      token: studentToken,
      body: { push_token: 'ExponentPushToken[smoke]', locale: 'fr', phone: '0600000001' },
    });
    assert.equal(profile.status, 200, 'POST /users/me must answer 200');
    assert.equal(
      (profile.json as { user: { push_token: string } }).user.push_token,
      'ExponentPushToken[smoke]',
      'the push token must be stored on the user row',
    );

    const meAfter = await call('/auth/me', { token: studentToken });
    assert.equal(
      (meAfter.json as { user: { push_token: string } }).user.push_token,
      'ExponentPushToken[smoke]',
      'GET /auth/me must return the push token',
    );

    const childProfile = await call(`/users/${studentId}`, { token: parentToken });
    assert.equal(childProfile.status, 200, 'a parent must read the profile of their child');
    assert.equal(
      (childProfile.json as { parent_ids: number[] }).parent_ids.length,
      1,
      'the child profile must list its parents',
    );

    const parentProfile = await call(`/users/${parentId}`, { token: studentToken });
    assert.equal(parentProfile.status, 200, 'a student must read the profile of their parent');
    assert.equal(
      (parentProfile.json as { student_ids: number[] }).student_ids.length,
      1,
      'the parent profile must list its children',
    );

    const selfProfile = await call(`/users/${studentId}`, { token: studentToken });
    assert.equal(selfProfile.status, 200, 'a user must read their own profile');

    const strangerProfile = await call(`/users/${studentId}`, { token: otherStudentToken });
    assert.equal(strangerProfile.status, 403, 'an unlinked user must not read this profile');
    console.log('✓ profile update (push_token) + linked user profiles');
  } finally {
    await new Promise<void>((resolve) => server.close(() => resolve()));
  }
}

async function main(): Promise<void> {
  try {
    await run();
  } catch (error) {
    console.error('SMOKE FAILED:', error);
    cleanup();
    process.exit(1);
  }
  cleanup();
  console.log('SMOKE OK');
  process.exit(0);
}

function cleanup(): void {
  for (const name of uploadedFiles) {
    try {
      fs.rmSync(path.join(config.uploadsDir, name), { force: true });
    } catch {
      /* best effort */
    }
  }
  try {
    db.close();
  } catch {
    /* already closed */
  }
  try {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  } catch {
    /* best effort */
  }
}

await main();
