import { Expo } from 'expo-server-sdk';

import { config } from './config.js';

let client: Expo | null = null;
let warnedMissingToken = false;
let initialised = false;

/**
 * Creates the Expo client only when `EXPO_ACCESS_TOKEN` is present.
 * Without a token the server keeps working — push is simply disabled.
 */
export function initPush(): void {
  if (initialised) return;
  initialised = true;
  const token = config.expoAccessToken;
  if (!token) {
    if (!warnedMissingToken) {
      warnedMissingToken = true;
      console.warn(
        '[push] EXPO_ACCESS_TOKEN is not set — Expo push notifications are disabled (in-app notifications still work).',
      );
    }
    return;
  }
  try {
    client = new Expo({ accessToken: token });
    console.log('[push] Expo push notifications enabled.');
  } catch (error) {
    client = null;
    console.warn('[push] could not initialise the Expo client:', errorMessage(error));
  }
}

export function pushEnabled(): boolean {
  return client !== null;
}

/**
 * Sends one push notification. Never throws: push delivery is best effort and
 * must not break the request that triggered it.
 */
export async function sendPush(
  pushToken: string | null | undefined,
  title: string,
  body: string | null | undefined,
  data?: Record<string, unknown>,
): Promise<void> {
  if (!client || !pushToken) return;
  try {
    await client.sendPushNotificationsAsync([
      {
        to: pushToken,
        title,
        body: body ?? undefined,
        data: data ?? undefined,
      },
    ]);
  } catch (error) {
    console.warn('[push] failed to send push notification:', errorMessage(error));
  }
}

function errorMessage(error: unknown): string {
  if (error instanceof Error) return error.message;
  return String(error);
}
