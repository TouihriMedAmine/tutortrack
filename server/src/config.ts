import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import dotenv from 'dotenv';

const moduleDir = path.dirname(fileURLToPath(import.meta.url));

/** Root of the server package (`server/`), works for both `src/` and `dist/`. */
export const repoRoot = path.resolve(moduleDir, '..');

// .env is optional; real env vars always win (dotenv never overrides).
dotenv.config({ path: path.join(repoRoot, '.env') });

/** Best-effort LAN IPv4 address, used as a last-resort public base URL. */
export function detectLanIp(): string {
  const nets = os.networkInterfaces();
  const candidates: string[] = [];
  for (const list of Object.values(nets)) {
    for (const entry of list ?? []) {
      if (String(entry.family) !== 'IPv4' && String(entry.family) !== '4') continue;
      if (entry.internal) continue;
      candidates.push(entry.address);
    }
  }
  // Prefer the usual home-LAN ranges (192.168.x / 10.x / 172.16-31.x).
  const preferred = candidates.find((ip) => /^192\.168\.|^10\.|^172\.(1[6-9]|2\d|3[01])\./.test(ip));
  return preferred ?? candidates[0] ?? '127.0.0.1';
}

function intEnv(name: string, fallback: number): number {
  const raw = process.env[name];
  if (raw === undefined || raw.trim() === '') return fallback;
  const parsed = Number.parseInt(raw, 10);
  return Number.isFinite(parsed) ? parsed : fallback;
}

export interface Config {
  port: number;
  jwtSecret: string;
  /** Where the signing secret came from — `'generated'` means we made it up. */
  jwtSecretSource: 'env' | 'generated';
  dbPath: string;
  uploadsDir: string;
  /**
   * Fixed public address of the server, or `null` when it has to be derived
   * from the incoming request. Hosts that only expose a port (`host:1234`)
   * cannot be known ahead of time, so the request host is the source of truth.
   */
  publicBaseUrl: string | null;
  expoAccessToken: string | null;
  timezone: string;
  /**
   * Fixed UTC offset in minutes for `timezone`, or `null` to let the runtime
   * resolve the named zone.
   *
   * Container images frequently ship an ICU build without the requested zone
   * (or without zoneinfo at all), so `TZ=Africa/Casablanca` silently behaves
   * like UTC. Setting `UTC_OFFSET_MINUTES` pins the offset and keeps the
   * 19:00 reminder at 19:00 local time.
   */
  utcOffsetMinutes: number | null;
  paymentThresholdEnv: number | null;
}

const port = intEnv('PORT', 4000);
const dbPath = path.resolve(process.cwd(), process.env.DB_PATH?.trim() || './data/tutortrack.db');
const uploadsDir = path.join(repoRoot, 'uploads');

const rawPublicBaseUrl = process.env.PUBLIC_BASE_URL?.trim();
const publicBaseUrl =
  rawPublicBaseUrl && rawPublicBaseUrl.length > 0 ? rawPublicBaseUrl.replace(/\/+$/, '') : null;

const expoAccessToken = process.env.EXPO_ACCESS_TOKEN?.trim() || null;
const timezone = process.env.TZ?.trim() || 'Africa/Casablanca';
const thresholdRaw = process.env.PAYMENT_THRESHOLD?.trim();
const offsetRaw = process.env.UTC_OFFSET_MINUTES?.trim();

/** Fixed UTC offset in minutes, when the host cannot resolve the named zone. */
const utcOffsetMinutes = offsetRaw ? Number.parseInt(offsetRaw, 10) : null;

/**
 * Resolves the JWT signing secret.
 *
 * Some hosts give us no way to paste a secret into a file (the Enzonic panel
 * console is not a shell), so when `JWT_SECRET` is absent we generate a strong
 * one on first boot and persist it next to the database. Sessions therefore
 * survive restarts without anyone having to manage the secret by hand.
 */
function resolveJwtSecret(): { secret: string; source: 'env' | 'generated' } {
  const fromEnv = process.env.JWT_SECRET?.trim();
  if (fromEnv && fromEnv.length > 0) return { secret: fromEnv, source: 'env' };

  const secretPath = path.join(path.dirname(dbPath), '.jwt-secret');
  try {
    const existing = fs.readFileSync(secretPath, 'utf8').trim();
    if (existing.length >= 32) return { secret: existing, source: 'generated' };
  } catch {
    /* first boot — no secret on disk yet */
  }

  const generated = crypto.randomBytes(48).toString('base64url');
  try {
    fs.mkdirSync(path.dirname(secretPath), { recursive: true });
    fs.writeFileSync(secretPath, generated, { encoding: 'utf8', mode: 0o600 });
  } catch (error) {
    console.warn('[config] could not persist the generated JWT secret:', error);
  }
  return { secret: generated, source: 'generated' };
}

const jwt = resolveJwtSecret();

export const config: Config = {
  port,
  jwtSecret: jwt.secret,
  jwtSecretSource: jwt.source,
  dbPath,
  uploadsDir,
  publicBaseUrl,
  expoAccessToken,
  timezone,
  utcOffsetMinutes:
    utcOffsetMinutes !== null && Number.isFinite(utcOffsetMinutes) ? utcOffsetMinutes : null,
  paymentThresholdEnv: thresholdRaw ? Number.parseInt(thresholdRaw, 10) : null,
};

/** Minimal shape of an Express request, enough to derive the public address. */
export interface RequestLike {
  protocol: string;
  get(name: string): string | undefined;
}

/**
 * Public address of this server. Falls back to the host the request arrived
 * on, which is what a shared-hosting panel such as Enzonic exposes.
 */
export function baseUrlFor(req: RequestLike): string {
  if (config.publicBaseUrl) return config.publicBaseUrl;
  const host = req.get('host') ?? `localhost:${config.port}`;
  const proto = req.protocol || 'http';
  return `${proto}://${host}`;
}

/** Absolute URL of a file stored in the uploads directory. */
export function publicFileUrl(fileName: string, req: RequestLike): string {
  return `${baseUrlFor(req)}/uploads/${fileName}`;
}

export function ensureDirs(): void {
  fs.mkdirSync(path.dirname(config.dbPath), { recursive: true });
  fs.mkdirSync(config.uploadsDir, { recursive: true });
}

/**
 * Reports how the timezone is actually resolved on this host.
 *
 * A runtime without zone data silently treats `TZ=Africa/Casablanca` as UTC,
 * which would move the 19:00 reminder one hour off. The resolved offset is
 * printed next to the configured one so a mismatch is visible in the logs.
 */
export function timezoneDiagnostics(): string {
  const now = new Date();
  const parts = [
    `TZ=${process.env.TZ ?? '<unset>'}`,
    `zone=${timezone}`,
    `icu=${process.versions.icu ?? 'none'}`,
  ];

  let intlOffset: number | null = null;
  try {
    const formatter = new Intl.DateTimeFormat('en-US', {
      timeZone: timezone,
      hour12: false,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
    });
    const bag: Record<string, string> = {};
    for (const part of formatter.formatToParts(now)) {
      if (part.type !== 'literal') bag[part.type] = part.value;
    }
    let hour = Number(bag.hour);
    if (hour === 24) hour = 0;
    const asUtc = Date.UTC(
      Number(bag.year),
      Number(bag.month) - 1,
      Number(bag.day),
      hour,
      Number(bag.minute),
      Number(bag.second),
    );
    intlOffset = Math.round((asUtc - Math.floor(now.getTime() / 1000) * 1000) / 60_000);
  } catch {
    intlOffset = null;
  }

  const format = (value: number) => `${value >= 0 ? '+' : ''}${value}min`;
  parts.push(intlOffset === null ? 'zoneOffset=unknown' : `zoneOffset=${format(intlOffset)}`);
  parts.push(
    config.utcOffsetMinutes === null
      ? 'override=none'
      : `override=${format(config.utcOffsetMinutes)}`,
  );

  return parts.join(' ');
}
