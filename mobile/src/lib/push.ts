/**
 * Push notifications — Expo Push Notifications service.
 *
 * The server stores the returned Expo push token on the user row and sends
 * through the Expo push service, so no FCM/APNs key handling is needed here.
 */

import Constants from 'expo-constants';
import * as Device from 'expo-device';
import * as Notifications from 'expo-notifications';
import { Platform } from 'react-native';

import { api } from './api';

Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowBanner: true,
    shouldShowList: true,
    shouldPlaySound: true,
    shouldSetBadge: true,
  }),
});

export async function ensureAndroidChannel() {
  if (Platform.OS !== 'android') return;
  await Notifications.setNotificationChannelAsync('tutortrack', {
    name: 'TutorTrack',
    importance: Notifications.AndroidImportance.HIGH,
    vibrationPattern: [0, 250, 250, 250],
    lightColor: '#007AFF',
  }).catch(() => undefined);
}

export async function requestPushToken(): Promise<string | null> {
  await ensureAndroidChannel();

  if (!Device.isDevice) {
    // Push tokens are only issued on real hardware.
    return null;
  }

  const existing = await Notifications.getPermissionsAsync().catch(() => null);
  let status = existing?.status ?? 'undetermined';

  if (status !== 'granted') {
    const requested = await Notifications.requestPermissionsAsync().catch(() => null);
    status = requested?.status ?? 'denied';
  }
  if (status !== 'granted') return null;

  const projectId =
    Constants.expoConfig?.extra?.eas?.projectId ?? Constants.easConfig?.projectId ?? undefined;

  try {
    const token = await Notifications.getExpoPushTokenAsync(
      projectId ? { projectId } : undefined,
    );
    return token.data;
  } catch {
    return null;
  }
}

/** Requests permission and pushes the token to the server. */
export async function enablePush(): Promise<{ ok: boolean; token: string | null }> {
  const token = await requestPushToken();

  if (token) {
    try {
      await api.updateMe({ push_token: token });
      return { ok: true, token };
    } catch {
      return { ok: false, token };
    }
  }

  // No remote token. On iOS a free Apple ID cannot enable the push
  // entitlement, so the daily reminders are delivered as local
  // notifications instead (see `lib/local-reminder.ts`) — the permission is
  // then what decides whether the device can show them.
  if (Platform.OS === 'ios') {
    const status = await Notifications.getPermissionsAsync().catch(() => null);
    return { ok: status?.status === 'granted', token: null };
  }

  return { ok: false, token: null };
}

export async function disablePush(): Promise<void> {
  await Notifications.setBadgeCountAsync(0).catch(() => undefined);
}
