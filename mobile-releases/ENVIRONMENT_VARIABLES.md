# TutorTrack — environment variables

Every variable the project uses, where it belongs, who owns it, and what
happens when it is missing.

**Rule:** no value in this document is a secret, and none of them is ever
written into the repository. The two secrets you own — the moderator password
and the Expo access token — are entered by you, in the places named below.

---

## 1. Server — the Enzo panel

The backend runs on the Enzonic shared host. Its variables live in the panel:
**Startup → Environment variables**. Changing a variable there and restarting
the server applies it.

| Variable | Required | Purpose | Current state |
|---|---|---|---|
| `MODERATOR_EMAIL` | recommended | Login of the tutor account. | set |
| `MODERATOR_PASSWORD` | recommended | Password of the tutor account. **Setting it again and restarting resets the account's password** — that is the rotation mechanism. | **needs rotation** |
| `MODERATOR_NAME` | optional | Display name of the tutor account. Defaults to `Tutor`. | set |
| `JWT_SECRET` | optional | Signing secret for the session tokens. When absent, a strong one is generated on first boot and persisted next to the database (mode `0600`), so sessions survive restarts either way. | generated on the host |
| `EXPO_ACCESS_TOKEN` | optional | Enables the server's Expo push notifications. Without it the API still works and in-app notifications still arrive; only the remote push is off. | **not set** |
| `PAYMENT_THRESHOLD` | optional | Sessions left before the parent is warned. Deliberately **unset** in production: the value is a per-server setting the app can change, and the variable would overwrite it on every restart. | unset (app setting) |
| `TZ` | set by the panel | Time zone of the daily 19:00 / 19:05 jobs. Must stay `Africa/Casablanca`. | set |
| `UTC_OFFSET_MINUTES` | set by the panel | Fixed UTC offset in minutes for `TZ` — `60` for Casablanca. The container image has no zone data, so without this the daily jobs would run an hour late. | set to `60` |
| `PORT` | set by the panel | The port the panel assigned. | set by the panel |
| `PUBLIC_BASE_URL` | set by the panel | The public address used in upload links. | `https://tutortrack.enzonic.dev` |
| `DB_PATH` | optional | SQLite database path. Defaults to `./data/tutortrack.db`. | default |

### 1.1 Rotating the moderator password — exact steps

The exposed password must be replaced. The server does the hashing; you only
choose the new value.

**Step 1 — generate a new password on this machine.** Do not type it into the
chat and do not write it into any file in the repository. This command puts
it in your clipboard and prints nothing:

```powershell
Add-Type -AssemblyName System.Security
$bytes = New-Object byte[] 24
[System.Security.Cryptography.RandomNumberGenerator]::Create().GetBytes($bytes)
$new = [Convert]::ToBase64String($bytes).TrimEnd('=').Replace('+','-').Replace('/','_')
Set-Clipboard -Value $new
Write-Host "New password copied to the clipboard ($($new.Length) characters)."
```

If `RandomNumberGenerator.Create().GetBytes` is not available on your
PowerShell, use:

```powershell
$alphabet = @((48..57) + (65..90) + (97..122))
$new = -join (1..32 | ForEach-Object { [char]$alphabet[(Get-Random -Maximum $alphabet.Count)] })
Set-Clipboard -Value $new
```

(`Get-Random -Unique` does not exist in Windows PowerShell 5.1 — this form
works on 5.1 and on PowerShell 7.)

**Step 2 — set it in the panel.** Enzonic → your TutorTrack application →
**Startup → Environment variables** → set `MODERATOR_PASSWORD` to the value in
your clipboard → save.

**Step 3 — restart the server.** Panel → *Restart* (or stop and start). The
boot routine re-hashes the new password into the moderator account and logs
`[moderator] password for <email> updated from the environment`.

**Step 4 — verify.** Run the verification script (it never prints a password):

```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File deploy\verify-password-rotation.ps1
```

It checks three things and prints only `OK` / `FAIL` lines:

* the **new** password (read from your clipboard, never echoed) logs in — 200;
* a deliberately wrong password is rejected — 401;
* the **old** password, extracted from the git history at runtime, is rejected
  — 401.

**Step 5 — optional: remove the old copy from the git history.** See
[`GIT_HISTORY_CLEANUP.md`](GIT_HISTORY_CLEANUP.md). The rotation is what
protects the account; the cleanup only removes the copy.

> The server also **re-downloads its bundle from GitHub on every boot** (the
> panel's startup command fetches `deploy/tutortrack-server.tar.gz` from
> `master`). Restarting after the rotation therefore also refreshes the
> running code — which is why the repository and the live server must stay in
> sync. Nothing in this cycle changed `server/src`, so the live bundle is
> unchanged.

---

## 2. Mobile app — build time

These are inlined into the JavaScript bundle when the app is built. They are
public values, not secrets.

| Variable | Where | Value | Purpose |
|---|---|---|---|
| `EXPO_PUBLIC_API_BASE_URL` | `mobile/eas.json` (every profile), the CI workflow, `mobile/scripts/build-android-release.ps1` | `https://tutortrack.enzonic.dev/api` | The API the app talks to. The app never points at `localhost`; the built bundle is checked for that on every release. |
| `EXPO_NO_DEV_MENU` | CI workflow | `1` | Removes the development menu from generated launch URLs. |
| `CI` | CI workflow | `1` | Makes the Expo CLI non-interactive. |
| `NODE_VERSION` | CI workflow | `22.23.2` | The Node version the iOS build runs on (Expo SDK 58 needs ≥ 22.13). |

The app can also be repointed at runtime from **Profile → Server**, which is
stored on the device — so a moved server does not need a rebuild.

### 2.1 What the app does **not** contain

No server password, no `EXPO_ACCESS_TOKEN`, no FCM file, no APNs key, no
signing certificate. The app only knows the public API URL and its own Expo
project ID (`a2072b34-a3a9-4538-9469-21b42ea40d5c`, public by design — it is
what lets `expo-notifications` register a push token).

---

## 3. Android signing — the build machine only

Never committed, never in the repository.

| Where | Name | Purpose |
|---|---|---|
| `mobile/credentials/tutortrack-release.keystore` | file | The private release key. **Back this up somewhere private and separate.** |
| `mobile/credentials/keystore.properties` | `storePassword`, `keyPassword`, `keyAlias` | The key's credentials. All three are required; the build stops if one is missing. |

The build script also accepts them from the environment, which is what CI
should use:

```
TUTORTRACK_UPLOAD_STORE_FILE      absolute path to the .keystore
TUTORTRACK_UPLOAD_STORE_PASSWORD
TUTORTRACK_UPLOAD_KEY_ALIAS
TUTORTRACK_UPLOAD_KEY_PASSWORD
```

The build verifies the produced APK against the pinned certificate fingerprint
`cc88cd87db9fc45a5f08de6e89021a08de83079964122007134c7997be8afb8a` and
refuses to publish anything else, so a debug-signed APK can never ship.

**Losing the key** means every future APK has a different signature: Android
refuses to update the installed app and every user has to uninstall and
reinstall, losing their session.

---

## 4. Expo account

| Item | Value |
|---|---|
| Account | `touihrimedamine` (created through GitHub sign-in — no password was ever chosen or stored by an assistant) |
| Organisation | `tutortrack` (owner) |
| Project ID | `a2072b34-a3a9-4538-9469-21b42ea40d5c` — written to `mobile/app.json` → `extra.eas.projectId` |
| Access token | **not needed** for the builds in this project: the iOS `.ipa` is compiled on a GitHub runner and signed locally with a free Apple ID. The token is only needed if you want EAS to build iOS for you (paid Apple Developer Program). |

---

## 5. Quick reference — what to change where

| I want to… | Where |
|---|---|
| change the tutor password | Enzo panel → `MODERATOR_PASSWORD` → restart |
| enable push notifications on Android | Enzo panel → `EXPO_ACCESS_TOKEN` → restart |
| move the server | `mobile/app.json` + `mobile/eas.json` (build time) **or** Profile → Server (on the device) |
| change the daily job times | `server/src/scheduler.ts` (needs a backend rebuild) |
| change the low-balance threshold | the app, Profile → the threshold setting (per server) |
| rotate the Android signing key | `mobile/credentials/` — see [`BUILD_GUIDE.md`](BUILD_GUIDE.md) |
