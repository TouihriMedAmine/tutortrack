# TutorTrack — Android installation guide

How to get TutorTrack onto the two Android phones.

**What you need:** the signed `android/production.apk` from this folder. No
account, no store, no Google Play, nothing to pay.

---

## 1. Install it

1. **Copy the APK to the phone** — USB cable, a cloud drive, a chat message,
   anything.
2. **Open it on the phone.** Android asks who may install it:
   tap **Settings → Allow from this source**, go back, tap **Install**.
3. Open **TutorTrack**.

The "allow from this source" prompt appears only the first time. After that
the app installs and updates like a normal app.

> Play Protect may show a warning about an app from outside the store. Tap
> **More details → Install anyway** — the APK is signed with TutorTrack's own
> private release key, and the certificate fingerprint is recorded in
> [`BUILD_GUIDE.md`](BUILD_GUIDE.md) so it can be checked.

---

## 2. Check the file arrived intact (recommended)

```powershell
Get-FileHash .\production.apk -Algorithm SHA256
```

Compare the result with `android/SHA256SUMS.txt`. On Linux:

```
sha256sum production.apk
```

---

## 3. Updating later

The APK is signed with the **same private key every time**, so a newer APK
installs **over** the old one and keeps all the data and the login session.

The only requirement: never lose
`mobile/credentials/tutortrack-release.keystore` and its password. A
different key would make Android refuse the update, and every user would have
to uninstall first — losing their session. Back the credentials folder up
somewhere private and separate from the repository.

---

## 4. What is in the build

| Property | Value |
|---|---|
| Package | `com.tutortrack.app` |
| Version | 1.0.0 (versionCode 2) |
| Minimum Android | 7.0 (API 24) |
| Target SDK | 36 |
| Architectures | `arm64-v8a` + `armeabi-v7a` |
| Permissions | `INTERNET`, `CAMERA`, `POST_NOTIFICATIONS`, `VIBRATE`, `ACCESS_NETWORK_STATE`, `WAKE_LOCK`, `RECEIVE_BOOT_COMPLETED`, `USE_BIOMETRIC`, `USE_FINGERPRINT`, `SYSTEM_ALERT_WINDOW`, the storage permissions capped at `maxSdkVersion=32`, plus the Firebase-messaging and battery-badge permissions |
| **RECORD_AUDIO** | **absent** — the app never records audio |
| JavaScript | bundled inside the APK — the app loads no code from a server |
| API | `https://tutortrack.enzonic.dev/api`, baked in at build time |

The app can be repointed at another server from **Profile → Server**, without
a rebuild.

---

## 5. Notifications

The 19:00 homework reminder and the 19:05 low-balance warning arrive as
**push notifications** on Android.

For that, the server needs its Expo access token — see
[`ENVIRONMENT_VARIABLES.md`](ENVIRONMENT_VARIABLES.md) (`EXPO_ACCESS_TOKEN` in
the Enzo panel). Without it the API keeps working and the in-app notifications
still arrive; only the remote push stays off.

The phone also needs the notification permission, which the app asks for the
first time it registers for push. It can be enabled later in
**Settings → Apps → TutorTrack → Notifications**.

---

## 6. If something goes wrong

| Symptom | Cause | Fix |
|---|---|---|
| "App not installed" | a different build is already installed (different signing key) | uninstall the old one first — that loses the session, so sign in again |
| The installer refuses the file | the download is incomplete | compare the checksum with `android/SHA256SUMS.txt` and copy the file again |
| Play Protect warns about an unknown source | expected for a sideloaded app | More details → Install anyway |
| The app opens but shows no data | the server address is wrong | *Profile → Server* → `https://tutortrack.enzonic.dev/api` |
| No push notifications | the server has no `EXPO_ACCESS_TOKEN`, or the permission was denied | see [`ENVIRONMENT_VARIABLES.md`](ENVIRONMENT_VARIABLES.md) and the phone's notification settings |
| The camera does not open | the camera permission was denied | *Settings → Apps → TutorTrack → Permissions → Camera* |
