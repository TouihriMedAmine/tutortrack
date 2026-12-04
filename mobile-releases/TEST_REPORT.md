# TutorTrack — test report

**Date:** 2026-12-04
**Build under test:** TutorTrack 1.0.0 (`versionCode` 2 / iOS build 2), `com.tutortrack.app`
**Backend under test:** `https://tutortrack.enzonic.dev/api` (the already-hosted
server — not rebuilt, replaced or modified for these releases)

---

## Summary

| # | Check | Result |
|---|---|---|
| 1 | TypeScript type check (`tsc --noEmit`) | **PASS** — exit 0 |
| 2 | Backend end-to-end smoke test (`npm run smoke`) | **PASS** — `SMOKE OK` |
| 3 | Live API — health, and login rejecting a wrong password | **PASS** |
| 4 | Expo project health (`expo-doctor`) | **19/20** — 4 packages a patch behind the SDK's recommendation (see §2.3) |
| 5 | `npm run lint` | 66 problems (45 errors, 21 warnings) — **unchanged baseline**, all pre-existing |
| 6 | Android release build — the documented command, end to end | **PASS** — exit 0 |
| 7 | Android APK signature verification (`apksigner`) | **PASS** |
| 8 | Android APK certificate matches the private release key | **PASS** — `release key : MATCH` |
| 9 | Android AAB signature verification (`jarsigner` / `keytool`) | **PASS** — `jar verified`, same certificate |
| 10 | Shipped APK: `versionCode`, `allowBackup`, backup rules, permissions | **PASS** |
| 11 | The secure-store module is compiled into the shipped APK | **PASS** |
| 12 | The shipped JS bundle points at the live API, with no localhost / LAN address | **PASS** |
| 13 | iOS unsigned `.ipa` build (GitHub Actions, macOS runner) | **PASS** |
| 14 | iOS `.ipa` verification (device binary, live API URL, no `localhost`, no profile) | **PASS** |
| 15 | The iOS CI artifact is deleted from the public repository after download | **PASS** — 0 artifacts remain |
| 16 | Git history scan — no other secret in any commit | **PASS** — clean |
| 17 | The cleaned git history | **prepared and verified**, not applied (it needs a force-push approval) |
| 18 | Push notifications end-to-end | **NOT RUN** — blocked on `EXPO_ACCESS_TOKEN` in the server environment (iOS uses local notifications) |
| 19 | On-device smoke test on the four phones | **NOT RUN** — requires physical devices |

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
| Android SDK | platforms 35 / 36 / 37, build-tools 37.0.0, NDK 27.1 |
| Gradle | 9.4.1 (via the wrapper) |
| Expo SDK | 58.1.0 / React Native 0.88 |
| Xcode (CI) | 26.6, iOS 26.5 SDK, on the `macos-26` runner |

---

## 2. Static checks

### 2.1 TypeScript — PASS

```
> npx tsc --noEmit
> (no output, exit code 0)
```

No type errors anywhere in the project, including the files changed this
cycle: `mobile/src/lib/token-storage.ts`, `mobile/src/lib/auth.tsx` and
`mobile/src/lib/local-reminder.ts`.

### 2.2 `expo-doctor` — 19/20

The one failing check is the package-version check:

```
✖ Check that packages match versions required by installed Expo SDK
  package             expected  found
  @expo/ui            ~58.1.0   58.0.30
  expo                ~58.1.1   58.1.0
  expo-notifications  ~58.1.11  58.1.10
  expo-router         ~58.0.34  58.0.33
```

**This is not a regression from this cycle.** The commit that added
`expo-secure-store` changed `mobile/package.json` by one line and
`mobile/package-lock.json` by ten — all of them the new package:

```
$ git show e550078 --stat -- mobile/package.json mobile/package-lock.json
 mobile/package-lock.json | 10 ++++++++++
 mobile/package.json      |  1 +
 2 files changed, 11 insertions(+)
```

The four versions above are exactly what the committed lock file has always
pinned. Expo has published newer patch releases since and updated its SDK
mapping, so the comparison now finds them behind. The same check reported
20/20 on 2026-12-01, against the older mapping.

The dependencies were deliberately left alone: both platforms build, both
artifacts are verified, and the lock file reproduces the build exactly (the
iOS CI uses `npm ci`). To align them later:

```powershell
cd mobile
npx expo install --fix
```

and then rebuild both platforms.

### 2.3 Lint — the baseline, unchanged

`npm run lint` exits **1** with **45 errors and 21 warnings** — the same
counts as before this cycle. They live in screen and component files
(`homework.tsx`, `sessions.tsx`, `notifications.tsx`, `forms.tsx`, `tab-bar.tsx`,
`ui.tsx`, `theme.ts`, `hooks.ts`, `push.ts`, …) and none of them is in a file
this work changed.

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
is outside the scope of this work. The app **builds, bundles, type-checks and
installs** — the React Compiler itself is enabled in `app.json`
(`experiments.reactCompiler: true`) and the release bundle compiles cleanly.
The complete lint output for this release is saved next to this file as
[`lint-report.txt`](lint-report.txt).

**Recommendation:** treat the lint cleanup as its own task, with a device to
test on. Do not bundle it with a release.

---

## 3. Backend integration

### 3.1 Smoke test — PASS

```
> cd server && npm run smoke
✓ GET /health
✓ POST /auth/login + GET /auth/me
✓ POST /users + POST /links
✓ POST /sessions + POST /payments + GET /students/:id/balance
✓ ownership rules on the balance
✓ POST /homework + photo upload + review
✓ notifications (review + unread count) + POST /upload
✓ the last moderator cannot be archived
✓ access control (401 / 403 / scopes)
✓ profile update (push_token) + linked user profiles
SMOKE OK
```

### 3.2 Live connectivity against the hosted server — PASS

```
GET  https://tutortrack.enzonic.dev/api/health
     -> {"ok":true,"time":"2026-12-04T21:37:08.013Z"}

POST https://tutortrack.enzonic.dev/api/auth/login   (deliberately wrong password)
     -> HTTP 401
```

The authenticated half of this check (login → `/auth/me` → `/users` →
`/sessions` → `/payments` → `/homework` → `/notifications` →
`/notifications/unread-count`) was run on 2026-12-01 and passed 8/8; it needs
the moderator password, which is only in the Enzo panel and is never written
down. It is re-runnable with the snippet in §8.

### 3.3 The production bundle points at the hosted server — PASS

Extracted from the **shipped** `production.apk` (`assets/index.android.bundle`,
2 799 616 bytes) and from the shipped `production.ipa`
(`Payload/TutorTrack.app/main.jsbundle`):

| Pattern | Expected | Found |
|---|---|---|
| `https://tutortrack.enzonic.dev/api` | present | **present in both** |
| `localhost:4000` | absent | **absent in both** |
| `192.168.*` | absent | **absent** |

The APK and the AAB carry a **byte-identical** JS bundle (2 799 616 bytes),
so both artifacts talk to the same server.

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

### 4.1 The build — PASS

The **documented command**, run from scratch on a clean native project:

```powershell
cd mobile
powershell -NoProfile -ExecutionPolicy Bypass -File scripts\build-android-release.ps1
```

```
==> TutorTrack 1.0.0 - Android release build
==> Regenerating the native project (expo prebuild)
  exit code : 0
==> Building (this compiles the native code, it takes a while)
  exit code : 0
==> Collecting the artifacts
==> Verifying the APK signature
  exit code : 0
  Verifies
  Verified using v2 scheme (APK Signature Scheme v2): true
  Number of signers: 1
  V2 Signer: certificate DN: CN=Amine Touihri, OU=TutorTrack, O=TutorTrack,
                      L=Casablanca, ST=Casablanca-Settat, C=MA
  certificate SHA-256 : cc88cd87db9fc45a5f08de6e89021a08de83079964122007134c7997be8afb8a
  release key         : MATCH
==> Done
```

`BUILD SUCCESSFUL in 27m 14s` in the Gradle log; the script exited 0.

| Artifact | Size |
|---|---|
| `production.apk` | 54 341 482 bytes (51.8 MB) |
| `production.aab` | 45 562 414 bytes (43.5 MB) |

### 4.1.1 Checksums of the shipped artifacts

```
1bd924b45e649682d9cc86b0bf55ea1bc895ee41f4f84140475540ebede62af1  production.apk
c501fdafb20ea79bbd9ff6bb1514c713de448707353e2b09f7ad913d2814f96c  production.aab
```

These match `android/SHA256SUMS.txt`, which the script writes automatically
after each build.

### 4.1.2 The Windows hang, and the real cause — FIXED

The previous cycle's script appeared to hang for hours after the build was
done. It was not Gradle: the build finished in 27 minutes and the script sat
there afterwards, because of **three different waits**, of which it used the
wrong one.

| Mechanism | Behaviour | Verdict |
|---|---|---|
| A pipeline (`& gradlew \| Out-String`) | returns when the **pipe** closes; the Gradle daemon inherits the pipe's handles, so it stays open for as long as the daemon lives | wrong |
| `Start-Process -Wait` | waits for the whole **process tree**; the daemon is a detached child | wrong |
| .NET `Process.WaitForExit()` with no timeout | waits for the process **and for the redirected standard streams to reach EOF**; the Gradle daemon inherits the client's standard handles, so that EOF never arrives | **wrong, and the one that bit** |

Two further defects were found while proving the fix:

* `Start-Process -PassThru` does not retain the process handle, so `ExitCode`
  came back **empty** after the process exited — the script would have
  treated any build as a success. The handle is now cached
  (`$null = $process.Handle`) before waiting.
* `Start-Process` in Windows PowerShell 5.1 does **not** quote an argument
  containing a space, so a wrapper path with a space was truncated at the
  first space. The path is now quoted explicitly.

**The fix** (`mobile/scripts/build-android-release.ps1`): the redirection is
done **inside a generated `.cmd` wrapper**, not by .NET, so .NET has no stream
to flush and the wait is purely "has the build process exited?"; the wait
uses the bounded `WaitForExit(ms)` overload, so a genuinely hung build is
reported as a timeout instead of blocking forever.

Every step writes its raw output to `mobile-releases/build-logs/`, and the
generated `.cmd` is kept next to the logs, so the exact command that ran is
recorded:

| File | Content |
|---|---|
| `prebuild.cmd` / `.out.log` / `.err.log` | the `expo prebuild` step |
| `gradle.cmd` / `.out.log` / `.err.log` | the Gradle build |
| `apksigner.cmd` / `.out.log` / `.err.log` | the signature verification |

The Gradle daemon is deliberately left running — it is what makes the next
build fast, and it was never what the script was waiting for.

### 4.2 Manifest / badging — PASS

Read back out of the **shipped** APK with `aapt2 dump badging`:

| Property | Value |
|---|---|
| Package | `com.tutortrack.app` |
| Version | 1.0.0 (**versionCode 2**) |
| minSdk / targetSdk / compileSdk | 24 / 36 / 37 |
| Launcher activity | `com.tutortrack.app.MainActivity` |
| Native code | `arm64-v8a`, `armeabi-v7a` |
| JS bundle | `assets/index.android.bundle` (2.80 MB) — bundled, not loaded from a server |
| Embedded app config | `assets/app.config` — carries `extra.eas.projectId`, `owner: tutortrack` and `ITSAppUsesNonExemptEncryption: false` |
| Permissions | `INTERNET`, `CAMERA`, `POST_NOTIFICATIONS`, `VIBRATE`, `ACCESS_NETWORK_STATE`, `WAKE_LOCK`, `RECEIVE_BOOT_COMPLETED`, `USE_BIOMETRIC`, `USE_FINGERPRINT`, `SYSTEM_ALERT_WINDOW`, the storage permissions capped at `maxSdkVersion=32`, and the FCM/battery badge permissions |
| `RECORD_AUDIO` | **absent** |

`RECORD_AUDIO` was removed by setting `microphonePermission: false` on the
`expo-image-picker` plugin — the app does not record audio, and asking for the
permission it never uses is a privacy and review problem.

`SYSTEM_ALERT_WINDOW` is also declared. It comes from Expo's own application
template, not from anything this app does, and it is not granted at runtime.

### 4.3 The hardening, verified in the shipped binary — PASS

Read with `aapt2 dump xmltree` on the packaged `AndroidManifest.xml`:

```
E: application
  A: android:name="com.tutortrack.app.MainApplication"
  A: android:allowBackup=false                       <-- was true
  A: android:fullBackupContent=@0x7f150009           <-- secure_store_backup_rules
  A: android:dataExtractionRules=@0x7f15000a         <-- secure_store_data_extraction_rules
  A: android:extractNativeLibs=false
```

and in the AAB's protobuf manifest: `com.tutortrack.app`, `allowBackup`,
`fullBackupContent`, `dataExtractionRules`, `secure_store` and
`POST_NOTIFICATIONS` are all present; `RECORD_AUDIO` is absent.

The secure-store module really is compiled in — the shipped dex contains
`expo/modules/securestore` and references `AndroidKeyStore`. On Android,
`expo-secure-store` stores **AES/GCM/NoPadding ciphertext** in the app's
private preferences, with the AES key generated in and held by the Android
keystore; on iOS it uses the Keychain. The token never sits in plain text.

### 4.4 Signature — PASS

```
apksigner verify --verbose --print-certs production.apk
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

The `.aab` was verified separately — `jar verified.` — and carries the same
certificate:

```
$ keytool -printcert -jarfile production.aab
Owner: CN=Amine Touihri, OU=TutorTrack, O=TutorTrack, L=Casablanca, ST=Casablanca-Settat, C=MA
  SHA256: CC:88:CD:87:DB:9F:C4:5A:5F:08:DE:6E:89:02:1A:08:DE:83:07:99:64:12:20:07:13:4C:79:97:BE:8A:FB:8A
```

That is `cc88cd87db9fc45a5f08de6e89021a08de83079964122007134c7997be8afb8a` —
the pinned release key, byte for byte.

### 4.5 A real defect found and fixed in the previous cycle — debug-key signing

Still worth recording, because the guard against it is in the shipped script.

During that rebuild the log showed:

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
   explicit message if any of the four credentials is missing or empty.
3. `mobile/scripts/build-android-release.ps1` — after the build it reads the
   certificate SHA-256 out of the APK and compares it to the pinned release
   fingerprint. A mismatch aborts with "the build was signed with the debug
   key — refusing to publish it".
4. `mobile/plugins/withAndroidReleaseSigning.js` — a **partial** credential set
   (some of the four set) now throws. Previously it warned and continued. No
   credentials at all still leaves the template alone, so a plain
   `expo prebuild` keeps working for development builds.

---

## 5. iOS — built unsigned, for the free sideload route

The route: the user cannot pay the $99/year Apple Developer Program fee, and
the app is only needed on two iPhones, so it is **not** going to the App Store.

**The route that works for $0:** compile the app on GitHub's macOS runners
(free and unlimited for public repositories) with **code signing switched
off**, and let the owner sign the resulting `.ipa` on their own Windows PC
with a **free Apple ID**. Apple grants a free *personal team* signature for
one's own devices; it is valid for **7 days** and is renewed by the
sideloading tool. No Apple credential ever reaches the repository or CI.

The workflow is `.github/workflows/ios-ipa.yml`. Run `47436411160`, started
2026-12-04T22:15:12Z — the run for the final commit:

| Step | Command | Result |
|---|---|---|
| Dependencies | `npm ci` in `mobile/` | PASS |
| Native project | `npx expo prebuild --platform ios --clean --no-install` | PASS |
| Pods | `npx pod-install` in `mobile/ios` | PASS |
| Compile | `xcodebuild -sdk iphoneos -destination 'generic/platform=iOS'` with `CODE_SIGNING_ALLOWED=NO` | PASS |
| Package | `Payload/TutorTrack.app` → `production.ipa` | PASS |
| Verify | bundle id, version, minimum iOS, device (not simulator) binary, embedded JS bundle with the live API URL and no `localhost`, **no embedded provisioning profile** | PASS |
| Upload | workflow artifact `tutortrack-ios-unsigned-ipa` | PASS |

The runner is `macos-26` (Xcode 26.6, iOS 26.5 SDK) because Expo SDK 58 /
React Native 0.88 require Xcode ≥ 26.4 — the `macos-15` image only reaches
Xcode 26.3.

### 5.1 The shipped `.ipa`

| Property | Value |
|---|---|
| File | `ios/production.ipa` |
| Size | 17 364 917 bytes (16.6 MB) |
| SHA-256 | `454325e13c6a28190ae56045235bd93a5678ba0b4ef3f2f1417e202bac19bb4d` |
| Bundle identifier | `com.tutortrack.app` |
| Version | 1.0.0 (**build 2**) |
| Minimum iOS | 16.4 |
| Native binary | **arm64 device build** (thin arm64 Mach-O, no simulator slice) |
| JS bundle | `Payload/TutorTrack.app/main.jsbundle`, embedded |
| API URL in the bundle | `https://tutortrack.enzonic.dev/api` present, no `localhost` |
| Secure store in the bundle | present |
| Signing | **none** — no `embedded.mobileprovision`, as intended; the sideloading tool applies the owner's free-Apple-ID signature |

The checksum computed on the runner and the checksum of the downloaded
artifact are **identical**, so the file survived the transfer intact. The
workflow artifact was deleted from GitHub after the download — the run now
reports **0 artifacts** — so nothing stays published on the public
repository. The workflow can be re-run at any time to produce it again.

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
`extra.router.asyncRoutes.web` flag.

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

---

## 6. Security verification

### 6.1 The git history — PASS (one secret, contained)

A scan of **all 12 commits** found exactly one exposed value: the moderator
password, in `mobile-releases/TEST_REPORT.md`, in **4 commits**
(`b70c206`, `c9349cd`, `bd41e15`, `adc8ee3`).

Everything else was scanned and is **clean**: no private keys, no AWS, Google,
Slack or GitHub tokens, no `.env`, no keystores, no `*.p12` / `*.p8` / `*.pem`,
no binaries. The only `ExponentPushToken[` match in the whole history is the
dummy `ExponentPushToken[smoke]` in `server/src/scripts/smoke.ts`.

A rewritten history was prepared with `git-filter-repo` 2.47.0 and verified:
branch `history-cleanup` = `52eec9f`, 12 commits, the same file list (116
files), the same tree, the same messages, authors and dates, and **zero**
matches for the pattern. `master` was left at the published `e550078` (an
identical tree) so normal pushes still work, and **nothing was force-pushed**.

`master` then moved on to `2ed9bcc` (the documentation commit), so the cleaned
history was replayed on top of it — branch `cleanup-verify` = `942a9af`:

| Check | Result |
|---|---|
| Commits | 13 (the 12 rewritten + the documentation commit) |
| `git diff master cleanup-verify` | **empty** — identical content |
| Full scan of every commit | **0** matches |

A full scan of `master` itself finds the password in exactly the 4 documented
commits. See [`GIT_HISTORY_CLEANUP.md`](GIT_HISTORY_CLEANUP.md).

### 6.2 The moderator password — rotation prepared, awaiting the panel

The password itself was removed from the document in the previous cycle and
replaced with a read from the Enzo panel. It is still in the history of the
earlier commits, so it must be **rotated**.

`server/src/moderator.ts` sets the moderator account's password from the
`MODERATOR_PASSWORD` environment variable on every boot, so the rotation is a
panel action and not a code change:

1. set a new `MODERATOR_PASSWORD` in the Enzo panel's environment variables,
2. restart the server,
3. run `deploy\verify-password-rotation.ps1`.

The script reads the old value out of the git history **at runtime** and the
new one from the clipboard or a prompt, and prints only `OK`, `FAIL` and `SKIP`
— never a password. Exact steps in
[`ENVIRONMENT_VARIABLES.md`](ENVIRONMENT_VARIABLES.md) §1.1.

The full review — ten findings, with verdicts and the recommended patches for
the ones that were deliberately not applied — is in
[`SECURITY_AUDIT.md`](SECURITY_AUDIT.md).

---

## 7. Push notifications — partially enabled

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

On iOS, push additionally requires the paid Apple Developer Program; the free
build uses the local notifications described in §5.2.

---

## 8. What a tester should do next

1. Install `android/production.apk` on one phone and log in.
2. Check that the home screen loads data from the hosted server (it should,
   over HTTPS, with no local server running).
3. Create a user, a parent-student link, a homework item and a payment from
   the moderator account, and confirm they appear on the second phone.
4. Confirm the notifications badge updates.
5. **Rotate the moderator password** in the Enzo panel, restart the server, and
   run `deploy\verify-password-rotation.ps1` — the old value is in the public
   history and must be considered compromised.
6. On the iPhones: download the unsigned `production.ipa` from the CI run,
   install it with Sideloadly (or AltStore) using a free Apple ID, then log in
   with the same account — the data comes from the same server, so it is
   already there. See [`IOS_INSTALLATION_GUIDE.md`](IOS_INSTALLATION_GUIDE.md).
7. On an iPhone, open the app once during the day and check that the 19:00
   homework reminder arrives as a local notification.

Steps 1–4 are the acceptance test for this release.

---

## 9. How to reproduce the checks

```powershell
cd mobile
npx tsc --noEmit                          # type check          -> exit 0
npx expo-doctor                           # project health     -> 19/20 (see 2.2)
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
Invoke-RestMethod -Uri 'https://tutortrack.enzonic.dev/api/users' -Headers $hdr -TimeoutSec 20
```

Reading the shipped APK's manifest (needs the Android SDK on PATH):

```powershell
$sdk = Join-Path $env:LOCALAPPDATA 'Android\Sdk'
& "$sdk\build-tools\37.0.0\aapt2.exe" dump badging .\mobile-releases\android\production.apk
& "$sdk\build-tools\37.0.0\aapt2.exe" dump xmltree --file AndroidManifest.xml `
    .\mobile-releases\android\production.apk
```

Checking the iOS artifact (needs Python, no Apple tooling):

```powershell
python .\mobile-releases\verify_ipa.py .\mobile-releases\ios\production.ipa
```
