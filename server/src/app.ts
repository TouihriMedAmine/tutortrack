import cors from 'cors';
import express, { Router, type Express } from 'express';
import multer from 'multer';

import { config, ensureDirs } from './config.js';
import { applyEnvOverrides } from './db.js';
import { HttpError } from './http.js';
import { authRouter } from './routes/auth.js';
import { homeworkRouter } from './routes/homework.js';
import { linksRouter } from './routes/links.js';
import { notificationsRouter } from './routes/notifications.js';
import { paymentsRouter } from './routes/payments.js';
import { sessionsRouter } from './routes/sessions.js';
import { uploadRouter } from './routes/upload.js';
import { usersRouter } from './routes/users.js';

export function createApp(): Express {
  ensureDirs();
  applyEnvOverrides();

  const app = express();
  app.disable('x-powered-by');

  // The public address is reached through a reverse proxy (Cloudflare in front of
  // the Enzonic port), so the original scheme and client IP arrive in headers.
  app.set('trust proxy', true);

  // LAN apps (Android / iOS) need CORS for everything.
  app.use(cors());
  app.use(express.json({ limit: '2mb' }));
  app.use(express.urlencoded({ extended: true, limit: '2mb' }));

  const api = Router();

  api.get('/health', (_req, res) => {
    res.json({ ok: true, time: new Date().toISOString() });
  });

  api.use(authRouter);
  api.use(usersRouter);
  api.use(linksRouter);
  api.use(sessionsRouter);
  api.use(paymentsRouter);
  api.use(homeworkRouter);
  api.use(notificationsRouter);
  api.use(uploadRouter);

  // `GET /health` (no auth, also available without the /api prefix).
  app.get('/health', (_req, res) => {
    res.json({ ok: true, time: new Date().toISOString() });
  });

  // Uploaded files are served statically.
  app.use('/uploads', express.static(config.uploadsDir, { index: false, maxAge: '7d' }));

  // The documented base URL is `http://<server-ip>:4000/api`; the same routes are
  // also reachable without the `/api` prefix for convenience.
  app.use('/api', api);
  app.use('/', api);

  app.use((_req, res) => {
    res.status(404).json({ error: 'Not found' });
  });

  app.use((error: unknown, _req: express.Request, res: express.Response, _next: express.NextFunction) => {
    if (error instanceof HttpError) {
      res.status(error.status).json({ error: error.message });
      return;
    }
    if (error instanceof multer.MulterError) {
      res.status(400).json({ error: error.message });
      return;
    }
    // Malformed JSON / unsupported payload: body-parser sets `status`/`statusCode`.
    const status = (error as { status?: number; statusCode?: number } | null)?.status
      ?? (error as { statusCode?: number } | null)?.statusCode;
    if (typeof status === 'number' && status >= 400 && status < 500) {
      res.status(status).json({ error: 'Invalid request body' });
      return;
    }
    console.error('[api] unexpected error:', error);
    res.status(500).json({ error: 'Internal server error' });
  });

  return app;
}
