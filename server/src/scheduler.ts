import { config } from './config.js';
import { all, insertIgnore, one } from './db.js';
import { computeBalance, findUserById, nowIso, parentIdsOf } from './helpers.js';
import { createNotification } from './notify.js';

/**
 * In-process scheduler (no external cron). Times are local to the server's TZ
 * (`TZ` env var, default `Africa/Casablanca`).
 *
 *  - 19:00 — daily reminder for homework still in status `assigned` (or `rejected`)
 *  - 19:05 — payment-due warning for students with 0 < remaining <= threshold
 */

const HOMEWORK_JOB = 'homework_reminder';
const PAYMENT_JOB = 'payment_watch';

const tz = config.timezone;

/**
 * Fixed offset in ms when the host cannot resolve the named zone, else `null`.
 * `Intl` silently falls back to UTC on runtimes without zone data, which would
 * shift the daily jobs by the local offset.
 */
const fixedOffsetMs =
  config.utcOffsetMinutes === null ? null : config.utcOffsetMinutes * 60_000;

interface LocalParts {
  year: number;
  month: number;
  day: number;
  hour: number;
  minute: number;
  second: number;
}

function pad2(value: number): string {
  return value.toString().padStart(2, '0');
}

/** Wall-clock parts of `date` in the server timezone. */
function localParts(date: Date): LocalParts {
  if (fixedOffsetMs !== null) {
    const shifted = new Date(date.getTime() + fixedOffsetMs);
    return {
      year: shifted.getUTCFullYear(),
      month: shifted.getUTCMonth() + 1,
      day: shifted.getUTCDate(),
      hour: shifted.getUTCHours(),
      minute: shifted.getUTCMinutes(),
      second: shifted.getUTCSeconds(),
    };
  }

  const formatter = new Intl.DateTimeFormat('en-US', {
    timeZone: tz,
    hour12: false,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  });
  const parts: Record<string, string> = {};
  for (const part of formatter.formatToParts(date)) {
    if (part.type !== 'literal') parts[part.type] = part.value;
  }
  let hour = Number(parts.hour);
  if (hour === 24) hour = 0;
  return {
    year: Number(parts.year),
    month: Number(parts.month),
    day: Number(parts.day),
    hour,
    minute: Number(parts.minute),
    second: Number(parts.second),
  };
}

/** Offset of the timezone relative to UTC, in ms, at the given instant. */
function tzOffsetMs(date: Date): number {
  if (fixedOffsetMs !== null) return fixedOffsetMs;

  const parts = localParts(date);
  const asUtc = Date.UTC(
    parts.year,
    parts.month - 1,
    parts.day,
    parts.hour,
    parts.minute,
    parts.second,
  );
  return asUtc - Math.floor(date.getTime() / 1000) * 1000;
}

/** UTC instant of a local wall-clock time. */
function zonedToUtc(year: number, month: number, day: number, hour: number, minute: number): Date {
  const guess = Date.UTC(year, month - 1, day, hour, minute, 0);
  let offset = tzOffsetMs(new Date(guess));
  let timestamp = guess - offset;
  const refined = tzOffsetMs(new Date(timestamp));
  if (refined !== offset) {
    offset = refined;
    timestamp = guess - offset;
  }
  return new Date(timestamp);
}

/** `YYYY-MM-DD` of the given instant in the server timezone. */
export function localDateKey(date: Date = new Date()): string {
  const parts = localParts(date);
  return `${parts.year}-${pad2(parts.month)}-${pad2(parts.day)}`;
}

function nextLocalDay(parts: LocalParts, days: number): { year: number; month: number; day: number } {
  const shifted = new Date(Date.UTC(parts.year, parts.month - 1, parts.day + days, 12));
  return {
    year: shifted.getUTCFullYear(),
    month: shifted.getUTCMonth() + 1,
    day: shifted.getUTCDate(),
  };
}

interface Job {
  name: string;
  hour: number;
  minute: number;
  run: () => void;
}

const timers = new Set<NodeJS.Timeout>();

/**
 * Runs a job at most once per calendar day: the `job_runs` table holds the
 * unique (job, day) pair, so a restart after the run time catches up exactly once.
 */
function runJob(job: Job): void {
  const dateKey = localDateKey();
  const inserted = insertIgnore(
    'INSERT OR IGNORE INTO job_runs (job, run_date, ran_at) VALUES (?, ?, ?)',
    job.name,
    dateKey,
    nowIso(),
  );
  if (!inserted) {
    console.log(`[scheduler] "${job.name}" already ran on ${dateKey} — skipped.`);
    return;
  }
  try {
    job.run();
  } catch (error) {
    console.error(`[scheduler] job "${job.name}" failed:`, error);
  }
}

function arm(job: Job): void {
  const now = new Date();
  const parts = localParts(now);
  let target = zonedToUtc(parts.year, parts.month, parts.day, job.hour, job.minute);

  if (target.getTime() <= now.getTime()) {
    // Today's run time has already passed: catch up once, then wait for tomorrow.
    runJob(job);
    const tomorrow = nextLocalDay(parts, 1);
    target = zonedToUtc(tomorrow.year, tomorrow.month, tomorrow.day, job.hour, job.minute);
  }

  const delay = Math.max(0, target.getTime() - Date.now());
  console.log(
    `[scheduler] next "${job.name}" run at ${target.toISOString()} (local ${job.hour}:${pad2(job.minute)} ${tz}).`,
  );

  const timer = setTimeout(() => {
    timers.delete(timer);
    runJob(job);
    arm(job);
  }, delay);
  timers.add(timer);
}

/** 19:00 — one reminder per homework the student still has to send. */
function homeworkReminderJob(): void {
  const dateKey = localDateKey();
  const homework = all<{ id: number; student_id: number; title: string; status: string }>(
    "SELECT id, student_id, title, status FROM homework WHERE status IN ('assigned', 'rejected') ORDER BY id",
  );

  let created = 0;
  for (const item of homework) {
    const dedupeKey = `homework_daily:${item.id}:${dateKey}`;
    const inserted = insertIgnore(
      'INSERT OR IGNORE INTO notification_log (dedupe_key, created_at) VALUES (?, ?)',
      dedupeKey,
      nowIso(),
    );
    if (!inserted) continue; // already reminded today

    const student = findUserById(item.student_id);
    if (!student) continue;
    const french = student.locale !== 'en';
    const redo = item.status === 'rejected';

    createNotification(
      student.id,
      'homework_daily',
      french
        ? redo
          ? 'Ton devoir est à refaire — envoie une nouvelle photo'
          : 'Il te reste du travail à envoyer'
        : redo
          ? 'Your homework was sent back — upload a new photo'
          : 'You still have work to submit',
      french
        ? `${item.title} — ${redo ? 'renvoie une photo de ton travail corrigé' : 'envoie une photo de ton travail'}.`
        : `${item.title} — ${redo ? 'upload a new photo of the corrected work' : 'upload a photo of your work'}.`,
      { homework_id: item.id, status: item.status },
    );
    created += 1;
  }
  console.log(`[scheduler] homework reminder: ${created} notification(s).`);
}

/** 19:05 — warn the parents when a student runs out of sessions. */
function paymentWatchJob(): void {
  const dateKey = localDateKey();
  const students = all<{ id: number }>(
    "SELECT id FROM users WHERE role = 'student' AND archived = 0 ORDER BY id",
  );

  let created = 0;
  for (const student of students) {
    const balance = computeBalance(student.id);
    if (balance.remaining <= 0 || balance.remaining > balance.threshold) continue;

    const dedupeKey = `payment_due:${student.id}:${balance.remaining}:${dateKey}`;
    const inserted = insertIgnore(
      'INSERT OR IGNORE INTO notification_log (dedupe_key, created_at) VALUES (?, ?)',
      dedupeKey,
      nowIso(),
    );
    if (!inserted) continue; // already warned today for this remaining count

    for (const parentId of parentIdsOf(student.id)) {
      const parent = findUserById(parentId);
      if (!parent) continue;
      const french = parent.locale !== 'en';
      const plural = balance.remaining > 1;
      createNotification(
        parent.id,
        'payment_due',
        french
          ? `Il reste ${balance.remaining} séance${plural ? 's' : ''}`
          : `${balance.remaining} session${plural ? 's' : ''} remaining — time to top up`,
        french
          ? `Il reste ${balance.remaining} séance${plural ? 's' : ''} à ton enfant. Pense à recharger.`
          : `Your child has ${balance.remaining} session${plural ? 's' : ''} left. Time to top up.`,
        { student_id: student.id, remaining: balance.remaining },
      );
      created += 1;
    }
  }
  console.log(`[scheduler] payment watch: ${created} notification(s).`);
}

/** Starts the two daily jobs (with a catch-up run for a missed day). */
export function startScheduler(): void {
  const offset =
    fixedOffsetMs === null ? 'resolved from the system zone database' : `${fixedOffsetMs / 60_000} min (fixed)`;
  console.log(`[scheduler] started (timezone: ${tz}, offset: ${offset}).`);
  arm({ name: HOMEWORK_JOB, hour: 19, minute: 0, run: homeworkReminderJob });
  arm({ name: PAYMENT_JOB, hour: 19, minute: 5, run: paymentWatchJob });
}

export function stopScheduler(): void {
  for (const timer of timers) clearTimeout(timer);
  timers.clear();
}

/** Exposed for tests / manual triggers. */
export const schedulerJobs = {
  homeworkReminderJob,
  paymentWatchJob,
  localDateKey,
};

/** Number of times a job already ran on a given day (debug helper). */
export function jobRunCount(job: string, dateKey: string): number {
  const row = one<{ count: number }>(
    'SELECT COUNT(*) AS count FROM job_runs WHERE job = ? AND run_date = ?',
    job,
    dateKey,
  );
  return Number(row?.count ?? 0);
}
