# TutorTrack — deployment report

**Cycle:** production hardening and private delivery, 2026-12-01 → 2026-12-04
**Target:** four phones — 2 iPhone, 2 Android
**Backend:** `https://tutortrack.enzonic.dev/api` — the already-hosted server.
It was **not** rebuilt, redeployed or migrated; `server/src` is unchanged.
**Cost:** $0. No Apple Developer Program, no Google Play, no store, no purchase.

---

## 1. What this cycle delivered

| | Before | After |
|---|---|---|
| Session token storage | `AsyncStorage` (plain file, included in the cloud backup) | **Platform keystore** — an AES-GCM key in the Android keystore, the Keychain on iOS, with a one-off migration from the old value |
| Android cloud backup | enabled (the token could leave the device) | **disabled** (`android.allowBackup = false`) + the secure-store backup rules exclude the encrypted preferences |
| Build versions | `versionCode` 1 / build 1 | **2 / 2**, so the new artifacts update cleanly over the installed ones |
| Windows build script | hung for hours after the build finished (a false hang) | **fixed and proven** — see §5 |
| A secret in the public git history | the moderator password, in 4 commits | **rotation instructions + a verified clean history, prepared for approval** |
| Audit | none | **10 findings**, with verdicts and recommended patches — §3 |
| Deliverables | 3 binaries | 3 rebuilt, hardened and verified binaries |

**The one thing that is not finished** is the moderator password rotation: it
needs a value only you can set, in the Enzo panel. The old password must be
treated as compromised. Steps: [`ENVIRONMENT_VARIABLES.md`](ENVIRONMENT_VARIABLES.md).

---

## 2. The artifacts

| Platform | File | Size | SHA-256 |
|---|---|---|---|
| Android | `android/production.apk` | 54 341 482 bytes (51.8 MB) | `1bd924b45e649682d9cc86b0bf55ea1bc895ee41f4f84140475540ebede62af1` |
| Android | `android/production.aab` | 45 562 414 bytes (43.5 MB) | `c501fdafb20ea79bbd9ff6bb1514c713de448707353e2b09f7ad913d2814f96c` |
| iOS | `ios/production.ipa` | 17 364 932 bytes (16.6 MB) | `f92f32c535e1035998a0bb303dbd13c7af793fcfb03cc576721b307fd1c99473` |

All three were produced by the **same commit**, so both platforms ship the same
JavaScript. The APK and the AAB carry a byte-identical JS bundle
(2 799 616 bytes).

The names are fixed (`production.*`) so a script or a person always knows what
to look for, whatever version the app carries. The checksums are in
`android/SHA256SUMS.txt` and `ios/SHA256SUMS.txt`, and the iOS one is also
the checksum the CI runner computed — they match byte for byte.

---

## 3. The audit and what it produced

The full review is [`SECURITY_AUDIT.md`](SECURITY_AUDIT.md). Ten findings:

| # | Finding | Severity | Status |
|---|---|---|---|
| F-1 | Moderator password in the public git history | **Critical** | Rotation prepared; clean history prepared, awaiting your approval |
| F-2 | Moderator password rotation | — | Done in code, awaiting the panel action |
| F-3 | No rate limiting on `POST /auth/login` | Medium | Documented patch, **not applied** (see §6) |
| F-4 | CORS accepts every origin | Low | Documented patch, not applied |
| F-5 | A generated password is printed to the server log | Low | Documented patch, not applied |
| F-6 | Client-side token storage | Medium | **Fixed in this cycle** |
| F-7 | Uploaded files served without authentication | Low | Accepted — random 48-bit names, tutor-only usage |
| F-8 | `trust proxy` is unconditional | Info | Noted |
| F-9 | The JWT secret may be generated rather than supplied | Info | Noted — the generated one is written 0600 |
| F-10 | Dependency advisories | Info | 3 moderate, all Expo-CLI only, none shipped |

### What was checked and found clean

This matters as much as the findings, so it is recorded explicitly:

* Passwords are hashed with **bcrypt (cost 10)**; `password_hash` is never
  serialised into any API response.
* The JWT is **HS256**, expires after 30 days, and the **role is re-read from
  the database on every request** — a demoted moderator loses access
  immediately, without waiting for the token to expire.
* Every mutating route checks ownership; the **last moderator cannot be
  archived**.
* Uploads are restricted by MIME type and stored under randomised filenames.
* The deployed server tarball is **in sync** with `server/src` — both come from
  the same commit, `ed70a6b`.
* A scan of **all 12 commits** found no private keys, no AWS/Google/Slack/
  GitHub tokens, no `.env`, no keystores, no `*.p12`/`*.p8`/`*.pem`, and no
  binaries.
* `MODERATOR_PASSWORD` has **no hardcoded fallback** anywhere; the account
  password is set from the environment when the server boots.

---

## 4. The security work that was done

### 4.1 The client

* **`mobile/src/lib/token-storage.ts`** (new) — reads and writes the session
  token through `expo-secure-store`, falling back to `AsyncStorage` if the
  keystore is unavailable so the app never breaks. On first launch it migrates
  the old `AsyncStorage` token once.
* **`mobile/src/lib/auth.tsx`** — now uses that module.
* **`mobile/app.json`** — `android.allowBackup: false`, `android.versionCode: 2`,
  `ios.buildNumber: "2"`, and the `expo-secure-store` config plugin.
* **`mobile/package.json`** — `expo-secure-store ~58.0.3`.

The config plugin also writes `secure_store_backup_rules.xml` and
`secure_store_data_extraction_rules.xml` into the Android project, so the
encrypted preferences are excluded from both the legacy and the modern Android
backup paths. With `allowBackup` off, the app's data is never uploaded at all.

### 4.2 The moderator password

`server/src/moderator.ts` sets the moderator account's password from the
`MODERATOR_PASSWORD` environment variable on every boot, so rotating it is a
panel action, not a code change:

1. set a new `MODERATOR_PASSWORD` in the Enzo panel's environment variables,
2. restart the server,
3. run `deploy\verify-password-rotation.ps1` to confirm the old value is
   rejected and the new one works.

The script reads the old value out of the git history **at runtime** and the
new one from the clipboard or a prompt. It prints only `OK`, `FAIL` and `SKIP` —
never a password. The password is never typed into a terminal, a command line
or a document.

### 4.3 The git history

The exposed password appears in exactly **4 commits**, in one file
(`mobile-releases/TEST_REPORT.md`). A rewritten history was prepared with
`git-filter-repo` 2.47.0 and verified:

* branch **`history-cleanup`** = `52eec9f`, 12 commits, the same file list
  (116 files), the same tree, the same messages, authors and dates,
* **zero** matches for the pattern in any commit,
* `master` was left at the published `e550078` (an identical tree), so normal
  pushes still work.

**Nothing was force-pushed.** Applying it needs your explicit approval:
`git push --force-with-lease origin history-cleanup:master`. The full
procedure, the verification steps and the three options are in
[`GIT_HISTORY_CLEANUP.md`](GIT_HISTORY_CLEANUP.md).

Rotation is the real protection; rewriting the history is hygiene. Do the
rotation first.

### 4.4 Push notifications

The topology is documented in [`ENVIRONMENT_VARIABLES.md`](ENVIRONMENT_VARIABLES.md):
the app registers an Expo push token and the **server** delivers through
Expo's push service using its own `EXPO_ACCESS_TOKEN`. The app needs no FCM
file and no APNs key.

* Android push works once the server has the token.
* iOS push needs a paid Apple team, so the free route uses **local
  notifications** for the 19:00 homework reminder and the 19:05 low-balance
  reminder.

---

## 5. The Windows build hang — the real cause

The previous build script appeared to hang for hours after Gradle had
finished. It was not Gradle: the build completed in 27 minutes and the script
sat there afterwards. Three different waits were involved, and the script used
the wrong one.

| Mechanism | Behaviour | Verdict |
|---|---|---|
| A pipeline (`& gradlew \| Out-String`) | returns when the **pipe** closes; the Gradle daemon inherits the pipe's handles, so it stays open for as long as the daemon lives | wrong |
| `Start-Process -Wait` | waits for the whole **process tree**, and the daemon is a detached child | wrong |
| .NET `Process.WaitForExit()` with no timeout | waits for the process **and for the redirected standard streams to reach EOF** — and the Gradle daemon inherits the client's standard handles, so that EOF never arrives | **wrong, and the one that bit** |

**The fix** (`mobile/scripts/build-android-release.ps1`):

1. The redirection is done **inside a generated `.cmd` wrapper**, not by .NET.
   .NET then has no stream to flush, so the wait is purely "has the build
   process exited?".
2. The wait uses the **bounded** `WaitForExit(ms)` overload, so a genuinely
   hung build is reported as a timeout instead of blocking forever.
3. The process handle is **cached** (`$null = $process.Handle`) before waiting.
   Without that, `Start-Process -PassThru` releases the handle when the
   process exits and `ExitCode` comes back **empty** — the script would treat
   any build as a success.
4. The wrapper path is quoted explicitly, because `Start-Process` in Windows
   PowerShell 5.1 does not quote an argument that contains a space.

Each step writes its raw output to `mobile-releases/build-logs/`, and the
wrapper `.cmd` is kept next to the logs, so the exact command that ran is
recorded. On failure the script prints the exit code and the tail of both
logs.

The Gradle daemon is deliberately left running — it is what makes the next
build fast, and it is not what the script was ever waiting for.

---

## 6. What was deliberately **not** done

| Not done | Why |
|---|---|
| The backend was not rebuilt, redeployed or migrated | The brief forbids it. The deployed tarball is already in sync with `server/src`. |
| F-3, F-4 and F-5 were not patched | Same reason. The exact recommended patches are written out in `SECURITY_AUDIT.md` §2, ready for a cycle that is allowed to touch the server. |
| The git history was not rewritten on the remote | A force-push rewrites shared history. It needs your explicit approval. The cleaned branch is ready. |
| The moderator password was not rotated | It needs a value only you can set. The rotation is a panel action, and the verification script is ready. |
| The lint errors were not "fixed" | 45 errors and 21 warnings, all pre-existing, none in a file this cycle changed. Rewriting working screens to satisfy a lint false positive is a regression risk. The baseline is unchanged: **45 errors, 21 warnings**. |
| No store, no publication, no purchase | Out of scope by the brief and by the budget. |
| The iOS `.ipa` was not signed | Signing happens on your PC, with your free Apple ID. It never touches the repository or the CI. |

---

## 7. Verification

| Check | Result |
|---|---|
| `tsc --noEmit` | **PASS** (exit 0) |
| `npm run lint` | 66 problems (45 errors, 21 warnings) — **unchanged baseline** |
| `expo-doctor` | **19/20** — 4 Expo packages are a patch behind the SDK's recommended versions (see below) |
| `npm run smoke` (backend, end to end) | **PASS** — `SMOKE OK` |
| `GET /api/health` (live) | **PASS** — `{"ok":true}` |
| `POST /api/auth/login` with a wrong password | **PASS** — rejected, HTTP 401 |
| Android release build (the documented command, end to end) | **PASS** — `BUILD SUCCESSFUL`, script exit 0 |
| Android APK signature + certificate fingerprint | **PASS** — `release key : MATCH` |
| Android AAB signature + certificate fingerprint | **PASS** — `jar verified`, same certificate |
| `versionCode` / `versionName` in the shipped APK | **PASS** — `versionCode='2'`, `versionName='1.0.0'` |
| `android:allowBackup` in the shipped APK | **PASS** — `false` |
| `fullBackupContent` + `dataExtractionRules` in the shipped APK | **PASS** — the secure-store rules |
| The secure-store module in the shipped APK | **PASS** — `expo/modules/securestore` in the dex, `AndroidKeyStore` referenced |
| The JS bundle points at the live API, no localhost, no LAN address | **PASS** |
| `RECORD_AUDIO` absent / `POST_NOTIFICATIONS` present | **PASS** |
| The Expo project id in the embedded app config | **PASS** |
| iOS unsigned `.ipa` build (CI) | **PASS** |
| iOS `.ipa` verification (device binary, live API URL, no localhost, no profile) | **PASS** |
| iOS artifact deleted from the public repository after download | **PASS** — 0 artifacts remain |
| Push notifications end to end | **NOT RUN** — needs `EXPO_ACCESS_TOKEN` in the panel and a real device |
| On-device test on the four phones | **NOT RUN** — needs the hardware |

### The one advisory: `expo-doctor` 19/20

```
✖ Check that packages match versions required by installed Expo SDK
  package             expected  found
  @expo/ui            ~58.1.0   58.0.30
  expo                ~58.1.1   58.1.0
  expo-notifications  ~58.1.11  58.1.10
  expo-router         ~58.0.34  58.0.33
```

This is **not** caused by this cycle's work. The commit that added
`expo-secure-store` changed `mobile/package.json` by exactly one line and
`mobile/package-lock.json` by exactly ten — all of them the new package. The
versions of the four packages above are exactly what the committed lock file
has always pinned; Expo has since published newer patch releases and updated
its SDK mapping, so the check now compares them and finds them behind.

The dependencies were **left as they are** on purpose: both platforms build,
both artifacts are verified, the lock file reproduces the build exactly
(the iOS CI uses `npm ci`), and bumping four packages would mean rebuilding
both platforms for a patch-level difference. To align them later:

```powershell
cd mobile
npx expo install --fix
```

then rebuild both platforms.

---

## 8. What is left for you

| # | Action | Where |
|---|---|---|
| 1 | **Rotate `MODERATOR_PASSWORD`** in the Enzo panel, restart, then run `deploy\verify-password-rotation.ps1` | [`ENVIRONMENT_VARIABLES.md`](ENVIRONMENT_VARIABLES.md) §1.1 |
| 2 | Set `EXPO_ACCESS_TOKEN` (and optionally `JWT_SECRET`) in the panel's environment variables | [`ENVIRONMENT_VARIABLES.md`](ENVIRONMENT_VARIABLES.md) |
| 3 | Approve or decline the history cleanup: `git push --force-with-lease origin history-cleanup:master` | [`GIT_HISTORY_CLEANUP.md`](GIT_HISTORY_CLEANUP.md) |
| 4 | Install `android/production.apk` on the two Android phones | [`ANDROID_INSTALLATION_GUIDE.md`](ANDROID_INSTALLATION_GUIDE.md) |
| 5 | Sign and install `ios/production.ipa` on the two iPhones, then re-sign every ~6 days | [`IOS_INSTALLATION_GUIDE.md`](IOS_INSTALLATION_GUIDE.md) |
| 6 | Run the on-device acceptance test | [`TEST_REPORT.md`](TEST_REPORT.md) §7 |

---

## 9. How to rebuild everything

[`BUILD_GUIDE.md`](BUILD_GUIDE.md) — the Android script, the iOS workflow, and
the troubleshooting notes.

The short version:

```powershell
# Android (signed APK + AAB)
cd mobile
powershell -NoProfile -ExecutionPolicy Bypass -File scripts\build-android-release.ps1

# iOS (unsigned .ipa, on GitHub's macOS runner)
gh run list --workflow "ios-ipa.yml" --limit 3
gh run download <run-id> -n tutortrack-ios-unsigned-ipa -D .\mobile-releases\ios
```
