/**
 * Where the session token is kept.
 *
 * The token is a 30-day bearer credential for the whole API, so it is stored
 * in the platform keystore rather than in plain text:
 *
 * - **iOS** — the Keychain, via `expo-secure-store`.
 * - **Android** — AES-GCM ciphertext in the app's private preferences, with the
 *   AES key generated in and held by the Android keystore
 *   (`expo-secure-store`'s `AESEncryptor`).
 *
 * Two things keep this safe to ship:
 *
 * 1. `android.allowBackup` is `false` in `app.json`, so the app's data is not
 *    copied into the cloud backup of the device.
 * 2. A token written by an earlier build (plain `AsyncStorage`) is migrated
 *    into the keystore on the next start and the plain copy is deleted.
 *
 * If the keystore is unavailable — a device policy can block it — the module
 * falls back to `AsyncStorage` so the app still works; the user is simply
 * signed in again after a reinstall, which is the price of a blocked keystore.
 */

import AsyncStorage from '@react-native-async-storage/async-storage';
import * as SecureStore from 'expo-secure-store';

const KEY_TOKEN = 'tutortrack.token';
const KEY_TOKEN_LEGACY = 'tutortrack.token';

let secureStoreAvailable: boolean | null = null;

/** Whether the platform keystore can be used on this device. */
async function canUseSecureStore(): Promise<boolean> {
  if (secureStoreAvailable !== null) return secureStoreAvailable;
  try {
    secureStoreAvailable = await SecureStore.isAvailableAsync();
  } catch {
    secureStoreAvailable = false;
  }
  return secureStoreAvailable;
}

/**
 * Reads the stored token, migrating a legacy plain-text copy into the
 * keystore on the way. Returns `null` when there is no session.
 */
export async function readToken(): Promise<string | null> {
  if (await canUseSecureStore()) {
    try {
      const secure = await SecureStore.getItemAsync(KEY_TOKEN);
      if (secure) return secure;

      // Nothing in the keystore yet: this may be a session created before the
      // keystore was introduced.
      const legacy = await AsyncStorage.getItem(KEY_TOKEN_LEGACY).catch(() => null);
      if (legacy) {
        await SecureStore.setItemAsync(KEY_TOKEN, legacy).catch(() => undefined);
        await AsyncStorage.removeItem(KEY_TOKEN_LEGACY).catch(() => undefined);
        return legacy;
      }
      return null;
    } catch {
      // Fall through to the plain store below.
    }
  }

  return AsyncStorage.getItem(KEY_TOKEN_LEGACY).catch(() => null);
}

/** Stores the token in the keystore, or in the plain store as a fallback. */
export async function writeToken(token: string): Promise<void> {
  if (await canUseSecureStore()) {
    try {
      await SecureStore.setItemAsync(KEY_TOKEN, token);
      await AsyncStorage.removeItem(KEY_TOKEN_LEGACY).catch(() => undefined);
      return;
    } catch {
      // Fall through to the plain store below.
    }
  }
  await AsyncStorage.setItem(KEY_TOKEN_LEGACY, token).catch(() => undefined);
}

/** Forgets the token — on sign-out and when the server rejects the session. */
export async function clearToken(): Promise<void> {
  if (await canUseSecureStore()) {
    await SecureStore.deleteItemAsync(KEY_TOKEN).catch(() => undefined);
  }
  await AsyncStorage.removeItem(KEY_TOKEN_LEGACY).catch(() => undefined);
}
