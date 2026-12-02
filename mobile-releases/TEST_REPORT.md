# TutorTrack — test report

**Date:** 2026-12-01
**Build under test:** TutorTrack 1.0.0 (versionCode 1), `com.tutortrack.app`
**Backend under test:** `https://tutortrack.enzonic.dev/api` (the already-hosted
server — not rebuilt, replaced or modified for these releases)

---

## Summary

| # | Check | Result |
|---|---|---|
| 1 | TypeScript type check (`tsc --noEmit`) | **PASS** |
| 2 | Backend end-to-end smoke test (`npm run smoke`) | **PASS** |
| 3 | Expo project health (`expo-doctor`, 20 checks) | **PASS** 20/20 |
| 4 | Web bundle export (`expo export`) | **PASS** |
| 5 | Live API connectivity — all 8 endpoints the app calls | **PASS** 8/8 |
| 6 | Android release build (Gradle `assembleRelease` + `bundleRelease`) | **PASS** |
| 7 | APK signature verification (`apksigner`) | **PASS** |
| 8 | APK certificate matches the private release key | **PASS** |
| 9 | AAB signature verification (`jarsigner`) | **PASS** |
| 10 | Production bundle contains no `localhost` / LAN address | **PASS** |
| 11 | Microphone permission absent from the shipped manifest | **PASS** |
| 12 | `npm run lint` | **FAIL** — 45 errors, 21 warnings (pre-existing, unchanged by this work — see below) |
| 13 | iOS unsigned `.ipa` build (GitHub Actions, macOS runner) | **PASS** |
| 14 | iOS `.ipa` verification (device binary, live API URL, no `localhost`, no profile) | **PASS** |
| 15 | Push notifications end-to-end | **NOT RUN** — blocked on `EXPO_ACCESS_TOKEN` in the server environment (iOS uses local notifications) |
| 16 | On-device smoke test on the four phones | **NOT RUN** — requires physical devices |

Everything that could be verified from this machine was verified. The two
items that are not done are the two that need either the user's credentials
or physical hardware — they are listed explicitly rather than glossed over.

---

## 1. Toolchain used

| Tool | Version |
|---|---|
| Node.js | 24.16.0 |
| npm | 11.13 |
| JDK | OpenJDK 17 |
| Android SDK | platforms 35 / 36 / 37, build-tools 35 / 36 / 37, NDK 27.1 |
| Gradle | 9.4.1 (via the wrapper) |
| Expo SDK | 58.1.0 / React Native 0.88 |

---

## 2. Static checks

### 2.1 TypeScript — PASS

```
> npx tsc --noEmit
> (no output, exit code 0)
```

No type errors anywhere in the project, including the changed file
`mobile/src/lib/api.ts`.

### 2.2 `expo-doctor` — PASS (20/20)

The first run reported **19/20** with one failure:

```
✖ app.json: Property 'newArchEnabled' is not allowed.
```

**Cause:** `newArchEnabled` was removed from the Expo SDK 58 app config
schema — the New Architecture is the only architecture in SDK 58, so the flag
is obsolete. The Expo SDK 58 app config reference no longer lists it.

**Fix:** removed the `"newArchEnabled": true` line from `mobile/app.json`.
This is a no-op behaviourally — SDK 58 uses the New Architecture regardless —
but it removes the schema violation.

After the fix:

```
Running 20 checks on your project...
20/20 checks passed. No issues detected!
```

### 2.3 Lint — FAIL (pre-existing, not introduced here)

`npm run lint` exits **1** with **45 errors and 21 warnings**. These were
present before this work: they live in screen and component files
(`homework.tsx`, `sessions.tsx`, `notifications.tsx`, `forms.tsx`, `tab-bar.tsx`,
`ui.tsx`, `theme.ts`, `hooks.ts`, `push.ts`, …) and none of them is in a file
this task changed. `mobile/src/lib/api.ts` is lint-clean.

Breakdown of the 45 errors:

| Count | Rule | What it means |
|---|---|---|
| 30 | `react-hooks/refs` | "Cannot access refs during render" — the React Compiler lint rule |
| 10 | `react-hooks/set-state-in-effect` | "Calling setState synchronously within an effect" |
| 3 | `react-hooks/immutability` | "Cannot call impure function during render" |
| 1 | `react-hooks/exhaustive-deps` | `useCallback` dependency list is not an array literal |
| 1 | `import/namespace` | `'AndroidImportance' not found in imported namespace 'Notifications'` |

The last one is a **false positive**. `Notifications.AndroidImportance` *is*
exported at runtime — `expo-notifications` re-exports it through
`export * from './NotificationChannelManager.types'`, and the TypeScript type
check confirms it. The lint rule cannot follow that re-export chain. It was
deliberately **not** "fixed", because changing working code to satisfy a
lint false positive would be a regression risk for no benefit.

The React Compiler rules are a new, strict opinionated layer. Rewriting 44
screens to satisfy them is a large refactor with real regression risk, and it
is outside the scope of "configure and deploy the app". The app **builds,
bundles, type-checks and installs** — the React Compiler itself is enabled in
`app.json` (`experiments.reactCompiler: true`) and the release bundle compiles
cleanly. The complete lint output for this release is saved next to this file
as [`lint-report.txt`](lint-report.txt).

**Recommendation:** treat the lint cleanup as its own task, with a device to
test on. Do not bundle it with a release.

---

## 3. Backend integration

### 3.1 Smoke test — PASS

```
> cd server && npm run smoke
SMOKE OK
```

### 3.2 Live connectivity against the hosted server — PASS (8/8)

Every endpoint the app actually calls was exercised against
`https://tutortrack.enzonic.dev/api` with a real token:

| Endpoint | Result | Response |
|---|---|---|
| `GET /health` | OK | `{"ok":true,"time":"2026-12-01T20:46:59.113Z"}` |
| `POST /auth/login` | OK | token issued (213 chars) |
| `GET /auth/me` | OK | `{"user":{"id":1,"email":"ameene.touihri@gmail.com","role":"moderator",...}}` |
| `GET /users` | OK | `{"users":[{"id":1,...,"role":"moderator"}]}` |
| `GET /sessions` | OK | `{"sessions":[]}` |
| `GET /payments` | OK | `{"payments":[]}` |
| `GET /homework` | OK | `{"homework":[]}` |
| `GET /notifications` | OK | `{"notifications":[]}` |
| `GET /notifications/unread-count` | OK | `{"count":0}` |

The empty lists are correct — the database genuinely has no sessions, payments,
homework or notifications yet.

### 3.3 The production bundle points at the hosted server — PASS

The compiled JS bundle was extracted and searched:

| Pattern | Expected | Found |
|---|---|---|
| `https://tutortrack.enzonic.dev/api` | present | **1 occurrence** |
| `localhost:4000` | absent | **absent** |
| `192.168.*` | absent | **absent** |
| `localhost:8081` | inert | 1 occurrence |

The bundled JS is `assets/index.android.bundle`, 2 785 836 bytes, compiled
into the APK — the app never loads JavaScript from a server at runtime.

The `localhost:8081` hit is React Native's own Metro dev-server URL in the
`__DEV__` code path. `__DEV__` is compiled to `false` in a release build, so it
is unreachable at runtime.

The base URL is environment-driven with the hosted URL as the built-in
fallback:

```ts
// mobile/src/lib/api.ts
export const DEFAULT_API_BASE_URL =
  process.env.EXPO_PUBLIC_API_BASE_URL?.trim() || 'https://tutortrack.enzonic.dev/api';
```

Every profile in `eas.json` sets `EXPO_PUBLIC_API_BASE_URL` explicitly, so no
build can accidentally ship pointing at localhost.

---

## 4. Android release build

### 4.1 Build — PASS

```
gradlew assembleRelease bundleRelease -PreactNativeArchitectures=arm64-v8a,armeabi-v7a
BUILD SUCCESSFUL
```

| Artifact | Size |
|---|---|
| `TutorTrack-1.0.0.apk` | 51.7 MB (54 203 554 bytes) |
| `TutorTrack-1.0.0.aab` | 43.3 MB (45 453 291 bytes) |

The build was run four times: once from a clean `expo prebuild` (10 min 10 s),
again from the warm Gradle cache to confirm the whole script path — collection,
signature verification, checksum writing — exits 0 end to end, then twice more
after the Expo `projectId` and the iOS encryption-compliance key were added, so
the shipped binary provably matches the committed `app.json`.

### 4.1.1 Checksums of the shipped artifacts

```
638af5582f2b03f54330520a898df00514ca9756c4974309233e2f517553825b  TutorTrack-1.0.0.apk
bdd6bf20bd4a62700970a52012a31746e2d7e39c102e4e1643b63f8dde4be463  TutorTrack-1.0.0.aab
```

These match `android/SHA256SUMS.txt` exactly, and the script writes that file
automatically after each build.

### 4.1.2 Final rebuild (same commit as the iOS build)

The Android release was rebuilt once more after the iOS work, so both
platforms ship the **same commit** (`fb0fb9f`) and the same JavaScript:

| Artifact | Size | Change |
|---|---|---|
| `TutorTrack-1.0.0.apk` | 54 207 686 bytes (52.8 MB) | was 54 203 554 |
| `TutorTrack-1.0.0.aab` | 45 454 846 bytes (43.4 MB) | was 45 453 291 |

The difference is the new iOS reminder code, which Metro compiles into the
bundle on both platforms (it is guarded by `Platform.OS === 'ios'` at
runtime, so Android behaviour is unchanged). Verified inside the shipped
APK: `assets/index.android.bundle` is 2 789 968 bytes, contains the live API
URL once, no `localhost`, no LAN address, and the reminder identifier. The
signature was re-verified after the rebuild: `release key : MATCH`.

### 4.2 Manifest / badging

| Property | Value |
|---|---|
| Package | `com.tutortrack.app` |
| Version | 1.0.0 (versionCode 1) |
| minSdk / targetSdk / compileSdk | 24 / 36 / 37 |
| Label | TutorTrack |
| Launcher activity | `com.tutortrack.app.MainActivity` |
| Native code | `arm64-v8a`, `armeabi-v7a` |
| JS bundle | `assets/index.android.bundle` (2.79 MB) — bundled, not loaded from a server |
| Embedded app config | `assets/app.config` — carries `extra.eas.projectId`, `owner: tutortrack` and `ITSAppUsesNonExemptEncryption: false` |
| Permissions | `INTERNET`, `CAMERA`, `POST_NOTIFICATIONS` |
| `RECORD_AUDIO` | **absent** |

`RECORD_AUDIO` was removed by setting `microphonePermission: false` on the
`expo-image-picker` plugin — the app does not record audio, and asking for the
permission it never uses is a privacy and review problem.

`SYSTEM_ALERT_WINDOW` is also declared. It comes from Expo's own application
template, not from anything this app does, and it is not granted at runtime.

### 4.3 Signature — PASS

```
apksigner verify --verbose --print-certs TutorTrack-1.0.0.apk
Verifies
Verified using v2 scheme (APK Signature Scheme v2): true
Number of signers: 1
V2 Signer: certificate DN: CN=Amine Touihri, OU=TutorTrack, O=TutorTrack,
                      L=Casablanca, ST=Casablanca-Settat, C=MA
V2 Signer: certificate SHA-256 digest:
  cc88cd87db9fc45a5f08de6e89021a08de83079964122007134c7997be8afb8a
V2 Signer: key algorithm: RSA
V2 Signer: key size (bits): 2048
```

The build script reads that digest back out of the APK and compares it to the
pinned release fingerprint; it reported `release key : MATCH`.

The `.aab` was verified separately with `jarsigner` — `jar verified`, carrying
the same certificate (`CN=Amine Touihri, OU=TutorTrack, O=TutorTrack,
L=Casablanca, ST=Casablanca-Settat, C=MA`).

### 4.4 A real defect found and fixed — debug-key signing

During the final rebuild the log showed:

```
[withAndroidReleaseSigning] TUTORTRACK_UPLOAD_* not set - the release build will use the debug key.
```

**Cause:** `mobile/credentials/keystore.properties` contained `storePassword`
and `keyPassword` but **no `keyAlias` key**. The build script read
`$props['keyAlias']`, got an empty string, and the config plugin — which
treats "any of the four missing" as "no credentials" — left the template's
debug signing config in place. The build would have produced an APK signed
with the shared debug key. Such an APK *verifies fine*, installs fine, and
then breaks every future update, because Android requires the same key to
update an installed app.

**Four fixes, so it cannot happen again:**

1. `mobile/credentials/keystore.properties` — added `keyAlias=tutortrack`.
2. `mobile/scripts/build-android-release.ps1` — now fails the build with an
   explicit message if any of the four credentials is missing or empty,
   instead of continuing.
3. `mobile/scripts/build-android-release.ps1` — after the build it reads the
   certificate SHA-256 out of the APK and compares it to the pinned release
   fingerprint `cc88cd87…8afb8a`. A mismatch aborts with "the build was signed
   with the debug key — refusing to publish it".
4. `mobile/plugins/withAndroidReleaseSigning.js` — a **partial** credential set
   (some of the four set) now throws. Previously it warned and continued. No
   credentials at all still leaves the template alone, so a plain
   `expo prebuild` keeps working for development builds.

The build was rerun after the fix. The script now ends with:

```
==> Verifying the APK signature
  Verifies
  Verified using v2 scheme (APK Signature Scheme v2): true
  V2 Signer: certificate DN: CN=Amine Touihri, OU=TutorTrack, O=TutorTrack,
                      L=Casablanca, ST=Casablanca-Settat, C=MA
  certificate SHA-256 : cc88cd87db9fc45a5f08de6e89021a08de83079964122007134c7997be8afb8a
  release key         : MATCH
```

and exits 0.

---

## 5. iOS — built unsigned, for the free sideload route

The route changed after the first Android release: the user cannot pay the
$99/year Apple Developer Program fee, and the app is only needed on two
iPhones, so it is **not** going to the App Store.

**The route that works for $0:** compile the app on GitHub's macOS runners
(free and unlimited for public repositories) with **code signing switched
off**, and let the owner sign the resulting `.ipa` on their own Windows PC
with a **free Apple ID**. Apple grants a free *personal team* signature for
one's own devices; it is valid for **7 days** and is renewed by the
sideloading tool. No Apple credential ever reaches the repository or CI.

The workflow is `.github/workflows/ios-ipa.yml`:

| Step | Command | Result |
|---|---|---|
| Dependencies | `npm ci` in `mobile/` | PASS |
| Native project | `npx expo prebuild --platform ios --clean --no-install` | PASS |
| Pods | `npx pod-install` in `mobile/ios` | PASS |
| Compile | `xcodebuild -sdk iphoneos -destination 'generic/platform=iOS'` with `CODE_SIGNING_ALLOWED=NO` | PASS |
| Package | `Payload/TutorTrack.app` → `TutorTrack-1.0.0.ipa` | PASS |
| Verify | bundle id, version, minimum iOS, device (not simulator) binary, embedded JS bundle with the live API URL and no `localhost`, **no embedded provisioning profile** | PASS |
| Upload | workflow artifact `tutortrack-ios-unsigned-ipa` | PASS |

The runner is `macos-26` (Xcode 26.6, iOS 26.5 SDK) because Expo SDK 58 /
React Native 0.88 require Xcode ≥ 26.4 — the `macos-15` image only reaches
Xcode 26.3.

The same `expo prebuild` produced one real fix: the Android signing plugin
(`mobile/plugins/withAndroidReleaseSigning.js`) now returns early when there is
no `android/app/build.gradle`, which is the case in an iOS-only prebuild.

### 5.1 The shipped `.ipa`

| Property | Value |
|---|---|
| File | `ios/TutorTrack-1.0.0.ipa` |
| Size | 17 340 253 bytes (16.5 MB) |
| SHA-256 | `bf37bcca1098ee3edf1562ef3e2f3c2315349d7b8f791d1ed8a41461349ed2a0` |
| Bundle identifier | `com.tutortrack.app` |
| Version | 1.0.0 (1) |
| Minimum iOS | 16.4 |
| Native binary | arm64 device build (`--target-triple arm64-apple-ios16.4`) |
| JS bundle | `Payload/TutorTrack.app/main.jsbundle`, 3 040 345 bytes, embedded |
| API URL in the bundle | `https://tutortrack.enzonic.dev/api` — 1 occurrence, no `localhost`, no LAN address |
| Signing | **none** — no `embedded.mobileprovision`, as intended; the sideloading tool applies the owner's free-Apple-ID signature |

The checksum computed on the runner and the checksum of the downloaded
artifact are identical, so the file survived the transfer intact. The
workflow artifact was deleted from GitHub after the download, so nothing
stays published on the public repository — the workflow can be re-run at any
time to produce it again.

### 5.2 What the free route cannot do

| | Free Apple ID | Paid Apple Developer Program |
|---|---|---|
| Cost | $0 | $99 / year |
| Signature validity | 7 days | ~1 year |
| Remote push on iOS | **not possible** | yes |
| Installation | Sideloadly / AltStore | TestFlight |

Apple only allows the **push** capability for paid members, so an iPhone
signed with a free Apple ID can never receive a remote push. The server's
19:00 homework reminder and 19:05 low-balance warning therefore could not
reach the iPhones as pushes.

**What was done about it.** The app now schedules both reminders as **local
notifications** on iOS (`mobile/src/lib/local-reminder.ts`,
`mobile/src/components/reminder-scheduler.tsx`). A local notification needs no
push service: the OS keeps it on the device and fires it even with the app
closed. The wording is identical to the server's own daily jobs, and the
reminders are refreshed on every foreground so they always match the
outstanding homework. The one caveat: a local notification must be scheduled
before it can fire, so the app has to have been opened at least once that day.
Everything else — the in-app notification list, the badge, the homework and
payment screens — is identical on both platforms.

Android push is unaffected and works normally.

### 5.3 Expo account and project — PASS

The free Expo account was created and the project linked, verified from the CLI:

```
> npx eas-cli whoami
touihrimedamine
ameene.touihri@gmail.com

Accounts:
• touihrimedamine (Role: Owner)
• tutortrack (Role: Owner)

> npx eas-cli init --id a2072b34-a3a9-4538-9469-21b42ea40d5c
√ Project successfully linked (ID: a2072b34-a3a9-4538-9469-21b42ea40d5c) (modified app.json)
```

The account was created through GitHub sign-in, so no password was chosen or
stored by the agent. The linking added three things to `mobile/app.json`:
`extra.eas.projectId`, `owner: "tutortrack"`, and Expo's own
`extra.router.asyncRoutes.web` flag. `expo-doctor` was re-run afterwards and
still reports **20/20**.

The `projectId` was then baked into the release APK — read back out of
`assets/app.config` inside the shipped `.apk`:

```json
"extra": { "eas": { "projectId": "a2072b34-a3a9-4538-9469-21b42ea40d5c" } },
"owner": "tutortrack"
```

### 5.4 EAS iOS pre-flight — two real defects found and fixed

The iOS build was started non-interactively to validate the pipeline as far as
possible without an Apple account. EAS reached its credential step and refused
— which independently confirms why the free route cannot use EAS:

```
√ Using remote iOS credentials (Expo server)
Failed to set up credentials.
Credentials are not set up. Run this command again in interactive mode.
```

Before that it reported two configuration problems, both now fixed:

| EAS pre-flight message | Fix |
|---|---|
| `app.json is missing ios.infoPlist.ITSAppUsesNonExemptEncryption boolean` | Added `"ios": { "infoPlist": { "ITSAppUsesNonExemptEncryption": false } }`. The app only uses standard HTTPS/TLS, which Apple classifies as exempt — this is the value EAS CLI itself writes when you answer "Y" to the encryption prompt, and it stops App Store Connect asking the export-compliance questionnaire on every upload. |
| `The build profile has specified the channel "production", but the "expo-updates" package hasn't been installed` | Removed `channel` from all three profiles. Channels only apply to OTA updates, and `expo-updates` is not a dependency — the keys were inert and produced a warning on every build. |

`expo-doctor` still reports **20/20** after both changes. The only remaining
EAS message is the informational "your app uses Expo Go for development"
advisory, which is expected: the project has no `expo-dev-client` dependency
and the shipped app is a standalone release build.

---

## 6. Push notifications — partially enabled

Push needs three pieces, of which two are ready:

| Piece | State |
|---|---|
| The app registers an Expo push token and sends it to the server | ready (`mobile/src/lib/push.ts`) |
| The app has an `extra.eas.projectId` | **done** — `a2072b34-a3a9-4538-9469-21b42ea40d5c`, baked into the release APK |
| The server has `EXPO_ACCESS_TOKEN` in its environment | **not set** — the user must add it in the Enzo panel (it is a secret and must not be pasted to an agent) |

With a `projectId` present, Expo can route the token and the server can deliver
the notification — the only missing link is the server's own access token.

On Android, remote push also requires a **development build** — Expo Go has not
supported Android remote push since SDK 53. The APK delivered here is a
standalone binary with a real `projectId`-capable native project, so it can
receive push once the server token is set.

On iOS, push additionally requires the paid Apple Developer Program.

The server-side 19:00 homework reminder itself was already verified working
against the hosted server (`homework reminder: 0 notification(s)` fired on
time on 2026-12-01); what is missing is only the delivery path to the devices.

---

## 7. What a tester should do next

1. Install `android/TutorTrack-1.0.0.apk` on one phone and log in.
2. Check that the home screen loads data from the hosted server (it should,
   over HTTPS, with no local server running).
3. Create a user, a parent-student link, a homework item and a payment from
   the moderator account, and confirm they appear on the second phone.
4. Confirm the notifications badge updates.
5. On the iPhones: download the unsigned `.ipa` from the CI run, install it
   with Sideloadly (or AltStore) using a free Apple ID, then log in with the
   same account — the data comes from the same server, so it is already there.
   See [`ios/README.md`](ios/README.md) and
   [`DISTRIBUTION.md`](DISTRIBUTION.md).
6. On an iPhone, open the app once during the day and check that the 19:00
   homework reminder arrives as a local notification.

Steps 1–4 are the acceptance test for this release.

### A note on the moderator password

The moderator password used to be written literally in this file. That is a
secret in a **public** repository — it has been removed and replaced with a
read from the Enzo panel's `MODERATOR_PASSWORD` variable, but it is still in
the git history of the earlier commits. **Rotate the moderator password** (set
`MODERATOR_PASSWORD` in the Enzo panel's environment variables and restart
the server) and the old value stops mattering.

---

## 8. How to reproduce the checks

```powershell
cd mobile
npx tsc --noEmit                          # type check          -> exit 0
npx expo-doctor                           # project health     -> 20/20
npm run lint                              # lint               -> 1 (see 2.3)
cd ..\server
npm run smoke                             # backend            -> SMOKE OK
cd ..\mobile
powershell -NoProfile -ExecutionPolicy Bypass -File scripts\build-android-release.ps1
                                         # rebuild + verify the signature
```

Live backend check (the password comes from the Enzo panel's
`MODERATOR_PASSWORD` environment variable — it is never written down here, and
this repository is public):

```powershell
$body = @{ email = 'ameene.touihri@gmail.com'; password = (Read-Host -AsSecureString) } |
  ConvertTo-Json -Compress
$r = Invoke-RestMethod -Uri 'https://tutortrack.enzonic.dev/api/auth/login' `
     -Method Post -ContentType 'application/json' -Body $body -TimeoutSec 20
$hdr = @{ Authorization = "Bearer $($r.token)" }
Invoke-RestMethod -Uri 'https://tutortrack.enzonic.dev/api/users' -Headers $hdr
```
