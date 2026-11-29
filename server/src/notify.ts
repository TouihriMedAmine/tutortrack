import { findUserById, insertNotification } from './helpers.js';
import { sendPush } from './push.js';
import type { Notification, NotificationKind } from './types.js';

/**
 * Creates an in-app notification and mirrors it to the user's device through
 * Expo push (best effort — a push failure never breaks the caller).
 */
export function createNotification(
  userId: number,
  kind: NotificationKind,
  title: string,
  body: string | null = null,
  data: Record<string, unknown> | null = null,
): Notification {
  const notification = insertNotification(userId, kind, title, body, data);

  // Fire-and-forget: the DB row is the source of truth.
  void pushToUser(userId, title, body, data);
  return notification;
}

async function pushToUser(
  userId: number,
  title: string,
  body: string | null,
  data: Record<string, unknown> | null,
): Promise<void> {
  try {
    const user = findUserById(userId);
    if (!user?.push_token) return;
    await sendPush(user.push_token, title, body, data ?? undefined);
  } catch {
    // Push is optional — swallow every failure.
  }
}
