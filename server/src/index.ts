import { createApp } from './app.js';
import { config } from './config.js';
import { db } from './db.js';
import { initPush } from './push.js';
import { startScheduler, stopScheduler } from './scheduler.js';

const app = createApp();
initPush();

const server = app.listen(config.port, '0.0.0.0', () => {
  console.log(`[server] TutorTrack API listening on http://0.0.0.0:${config.port}`);
  console.log(`[server] Base URL for the mobile apps: ${config.publicBaseUrl}/api`);
});

startScheduler();

let closing = false;
function shutdown(signal: string): void {
  if (closing) return;
  closing = true;
  console.log(`[server] ${signal} received, shutting down…`);
  stopScheduler();
  server.close(() => {
    try {
      db.close();
    } catch {
      /* already closed */
    }
    process.exit(0);
  });
  setTimeout(() => process.exit(0), 3000).unref();
}

process.on('SIGINT', () => shutdown('SIGINT'));
process.on('SIGTERM', () => shutdown('SIGTERM'));
