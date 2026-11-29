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

const DEV_JWT_SECRET = 'tutortrack-dev-secret-change-me';

function intEnv(name: string, fallback: number): number {
  const raw = process.env[name];
  if (raw === undefined || raw.trim() === '') return fallback;
  const parsed = Number.parseInt(raw, 10);
  return Number.isFinite(parsed) ? parsed : fallback;
}

/** Best-effort LAN IPv4 address, used to build the default public base URL. */
export function detectLanIp(): string {
  const nets = os.networkInterfaces();
  const candidates: string[] = [];
  for (const list of Object.values(nets)) {
    for (const net of list ?? []) {
      if (String(net.family) !== 'IPv4' && String(net.family) !== '4') continue;
      if (net.internal) continue;
      candidates.push(net.address);
    }
  }
  // Prefer the usual home-LAN ranges (192.168.x / 10.x / 172.16-31.x).
  const preferred = candidates.find((ip) => /^192\.168\.|^10\.|^172\.(1[6-9]|2\d|3[01])\./.test(ip));
  return preferred ?? candidates[0] ?? '127.0.0.1';
}

export interface Config {
  port: number;
  jwtSecret: string;
  jwtSecretIsDefault: boolean;
  dbPath: string;
  uploadsDir: string;
  publicBaseUrl: string;
  expoAccessToken: string | null;
  timezone: string;
  paymentThresholdEnv: number | null;
}

const port = intEnv('PORT', 4000);
const envSecret = process.env.JWT_SECRET?.trim();
const dbPath = path.resolve(process.cwd(), process.env.DB_PATH?.trim() || './data/tutortrack.db');
const uploadsDir = path.join(repoRoot, 'uploads');
const publicBaseUrl = (
  process.env.PUBLIC_BASE_URL?.trim() || `http://${detectLanIp()}:${port}`
).replace(/\/+$/, '');
const expoAccessToken = process.env.EXPO_ACCESS_TOKEN?.trim() || null;
const timezone = process.env.TZ?.trim() || 'Africa/Casablanca';
const thresholdRaw = process.env.PAYMENT_THRESHOLD?.trim();

export const config: Config = {
  port,
  jwtSecret: envSecret && envSecret.length > 0 ? envSecret : DEV_JWT_SECRET,
  jwtSecretIsDefault: !envSecret || envSecret.length === 0,
  dbPath,
  uploadsDir,
  publicBaseUrl,
  expoAccessToken,
  timezone,
  paymentThresholdEnv: thresholdRaw ? Number.parseInt(thresholdRaw, 10) : null,
};

if (config.jwtSecretIsDefault) {
  console.warn(
    '[config] JWT_SECRET is not set — using the built-in development secret. Set JWT_SECRET in .env before exposing the server to the LAN.',
  );
}

/** Absolute URL of a file stored in the uploads directory. */
export function publicFileUrl(fileName: string): string {
  return `${config.publicBaseUrl}/uploads/${fileName}`;
}

export function ensureDirs(): void {
  fs.mkdirSync(path.dirname(config.dbPath), { recursive: true });
  fs.mkdirSync(config.uploadsDir, { recursive: true });
}
