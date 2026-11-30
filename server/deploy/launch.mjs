#!/usr/bin/env node
/**
 * TutorTrack launcher.
 *
 * The backend stores its data in `node:sqlite`, the SQLite build bundled with
 * Node.js itself. That module is only reachable:
 *
 *   - from Node 22.5 up to 22.12  ->  behind the `--experimental-sqlite` flag
 *   - from Node 22.13 / 23.4 / 24  ->  unflagged and stable
 *
 * The Enzonic panel lets you pick between Node 18, 20 and 22, so the runtime
 * that ends up on the host is not something the repository can pin down. This
 * launcher probes the interpreter and re-execs itself with the flag only when
 * the current version needs it.
 *
 * Usage:
 *   node deploy/launch.mjs                          # starts dist/index.js
 *   node deploy/launch.mjs dist/scripts/bootstrap.js --email a@b.c ...
 */
import { spawn } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const appRoot = path.resolve(here, '..');

const argv = process.argv.slice(2);
const entryIndex = argv.findIndex((arg) => !arg.startsWith('-'));
const entryArg = entryIndex === -1 ? 'dist/index.js' : argv[entryIndex];
const entryPath = path.isAbsolute(entryArg) ? entryArg : path.resolve(appRoot, entryArg);
const passthrough = argv.filter((_, index) => index !== entryIndex);

async function sqliteAvailable() {
  try {
    await import('node:sqlite');
    return true;
  } catch {
    return false;
  }
}

if (await sqliteAvailable()) {
  // Run the entry point in-process: no extra child, and SIGTERM reaches the
  // graceful shutdown handler in src/index.ts.
  process.argv = [process.argv[0], entryPath, ...passthrough];
  await import(pathToFileURL(entryPath).href);
} else if (process.env.TUTORTRACK_RESPAWNED === '1') {
  console.error('[launcher] node:sqlite is still unavailable after --experimental-sqlite.');
  console.error(`[launcher] This host runs ${process.version}. TutorTrack needs Node.js >= 22.5.`);
  console.error('[launcher] Pick the Node.js 22 runtime in the Enzonic panel and restart the server.');
  process.exit(1);
} else {
  const child = spawn(process.execPath, ['--experimental-sqlite', entryPath, ...passthrough], {
    stdio: 'inherit',
    env: { ...process.env, TUTORTRACK_RESPAWNED: '1' },
  });

  for (const signal of ['SIGINT', 'SIGTERM', 'SIGHUP']) {
    process.on(signal, () => {
      try {
        child.kill(signal);
      } catch {
        /* the child is already gone */
      }
    });
  }

  child.on('exit', (code, signal) => {
    if (signal) {
      process.kill(process.pid, signal);
    } else {
      process.exit(code ?? 0);
    }
  });
}
