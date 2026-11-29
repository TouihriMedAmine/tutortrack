import { Router } from 'express';

import { requireAuth } from '../auth.js';
import { all, one, run } from '../db.js';
import { nowIso, toNotification, type NotificationRow } from '../helpers.js';
import { notFound } from '../http.js';

export const notificationsRouter = Router();

/** `GET /notifications` — the caller's own, newest first. */
notificationsRouter.get('/notifications', requireAuth, (req, res) => {
  const rows = all<NotificationRow>(
    'SELECT * FROM notifications WHERE user_id = ? ORDER BY created_at DESC, id DESC',
    req.user!.id,
  );
  res.json({ notifications: rows.map(toNotification) });
});

/** `GET /notifications/unread-count` */
notificationsRouter.get('/notifications/unread-count', requireAuth, (req, res) => {
  const row = one<{ count: number }>(
    'SELECT COUNT(*) AS count FROM notifications WHERE user_id = ? AND read_at IS NULL',
    req.user!.id,
  );
  res.json({ count: Number(row?.count ?? 0) });
});

/** `POST /notifications/read-all` */
notificationsRouter.post('/notifications/read-all', requireAuth, (req, res) => {
  run(
    'UPDATE notifications SET read_at = ? WHERE user_id = ? AND read_at IS NULL',
    nowIso(),
    req.user!.id,
  );
  res.json({ ok: true });
});

/** `POST /notifications/:id/read` */
notificationsRouter.post('/notifications/:id/read', requireAuth, (req, res) => {
  const id = Number(req.params.id);
  const row = one<NotificationRow>('SELECT * FROM notifications WHERE id = ?', id);
  if (!row || row.user_id !== req.user!.id) throw notFound('Notification not found');

  if (row.read_at === null) {
    run('UPDATE notifications SET read_at = ? WHERE id = ?', nowIso(), id);
  }
  const updated = one<NotificationRow>('SELECT * FROM notifications WHERE id = ?', id)!;
  res.json({ notification: toNotification(updated) });
});
