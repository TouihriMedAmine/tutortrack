# TutorTrack — private mobile releases

Private, store-free builds of TutorTrack for four phones: two iPhones and two
Android phones. Nothing here is published to any store. The backend is the
already-hosted one at `https://tutortrack.enzonic.dev/api` — it was **not**
rebuilt, replaced or modified for these builds.

## Status

| Platform | Artifact | State |
|---|---|---|
| Android | `android/production.apk` | **Ready** — built, signed with the private release key, verified |
| Android | `android/production.aab` | **Ready** — same key, for a future Play upload |
| iOS | `ios/production.ipa` | **Ready** — built unsigned on a macOS runner, verified; signed on your PC with a free Apple ID |

Both platforms are done, and **neither costs anything**: no Apple Developer
Program, no Google Play account, no store, no publication. The iOS build is
unsigned on purpose — it is signed on the phone owner's own PC with a free
Apple ID, which is valid for 7 days and is renewed by the sideloading tool.

## What is in here

```
mobile-releases/
├─ README.md                    ← this file
├─ BUILD_GUIDE.md               ← how to rebuild everything from source
├─ DISTRIBUTION.md              ← the four-phone plan, at a glance
├─ IOS_INSTALLATION_GUIDE.md    ← sideload the .ipa on the two iPhones
├─ ANDROID_INSTALLATION_GUIDE.md← install the APK on the two Android phones
├─ SECURITY_AUDIT.md            ← the production security review + findings
├─ ENVIRONMENT_VARIABLES.md     ← every variable, where it goes, how to rotate
├─ GIT_HISTORY_CLEANUP.md       ← the cleaned history, and how to apply it
├─ DEPLOYMENT_REPORT.md         ← what was done in this cycle, and what is open
├─ TEST_REPORT.md               ← what was tested, what passed, what did not
├─ verify_apk.py                ← check the shipped APK (pure Python)
├─ verify_ipa.py                ← check the shipped .ipa (pure Python)
├─ scan_history.py              ← scan every commit for the exposed password
├─ lint-report.txt              ← the full lint output for this release
├─ android/
│  ├─ production.apk            install directly on a phone
│  ├─ production.aab            app bundle (Play Store format)
│  ├─ SHA256SUMS.txt            checksums for both files
│  └─ (build logs → ../build-logs/)
└─ ios/
   ├─ production.ipa            unsigned — sign it with a free Apple ID
   ├─ SHA256SUMS.txt            checksum
   └─ README.md                 how the .ipa is built
```

## Install in 30 seconds

**Android** — copy `android/production.apk` to the phone, tap it, allow
installs from that source, done. No account, no store, no Play.

**iPhone** — download the unsigned `.ipa` from the CI run, open it with
Sideloadly (or AltStore), sign with your free Apple ID, install. No account
to create, no store, no $99 — but the signature has to be renewed every
7 days. See [`IOS_INSTALLATION_GUIDE.md`](IOS_INSTALLATION_GUIDE.md).

## Which build is this?

| | |
|---|---|
| App name | TutorTrack |
| Version | 1.0.0 (Android `versionCode` 2, iOS build 2) |
| Package / bundle id | `com.tutortrack.app` |
| Android | minSdk 24 (Android 7.0+), targetSdk 36, ABIs `arm64-v8a` + `armeabi-v7a` |
| iOS | iOS 16.4+ |
| API base URL | `https://tutortrack.enzonic.dev/api` (baked in, HTTPS) |
| Expo project ID | `a2072b34-a3a9-4538-9469-21b42ea40d5c` (needed for push notifications) |
| Signing | private release key, `CN=Amine Touihri, OU=TutorTrack, O=TutorTrack, L=Casablanca, ST=Casablanca-Settat, C=MA` |
| Certificate SHA-256 | `cc88cd87db9fc45a5f08de6e89021a08de83079964122007134c7997be8afb8a` |
| Token storage | Android keystore (AES-GCM) / iOS Keychain (`expo-secure-store`) |
| Cloud backup | disabled on Android (`android.allowBackup = false`) |

The API address can still be changed at runtime from **Profile → Server**, so
the same APK works if the server ever moves.

## Security status

One finding is **critical** and needs an action from the account owner: the
moderator password was written in plain text in a document that was committed
to the public repository, so it must be considered compromised and rotated in
the Enzo panel. Everything else in the client is hardened — the session token
lives in the platform keystore, Android backups are off, and the signing key
is pinned by fingerprint.

The full review, with the exact panel steps, is in
[`SECURITY_AUDIT.md`](SECURITY_AUDIT.md). The rotation recipe is in
[`ENVIRONMENT_VARIABLES.md`](ENVIRONMENT_VARIABLES.md).

## Why the binaries are not in git

This repository is public. The APK, the AAB, the `.ipa` and the signing
keystore are all excluded from git (`.gitignore`), and the release key lives in
`mobile/credentials/` on the build machine only. Back that folder up somewhere
private and separate — losing it means every future APK has a different
signature, Android refuses to update the installed app, and everyone has to
uninstall and reinstall, losing their session.

## Read next

* [`IOS_INSTALLATION_GUIDE.md`](IOS_INSTALLATION_GUIDE.md) — install on the two iPhones
* [`ANDROID_INSTALLATION_GUIDE.md`](ANDROID_INSTALLATION_GUIDE.md) — install on the two Android phones
* [`BUILD_GUIDE.md`](BUILD_GUIDE.md) — rebuild the APK/AAB, build the iOS `.ipa`
* [`SECURITY_AUDIT.md`](SECURITY_AUDIT.md) — the security review and what needs a decision
* [`ENVIRONMENT_VARIABLES.md`](ENVIRONMENT_VARIABLES.md) — rotate the password, set the tokens
* [`GIT_HISTORY_CLEANUP.md`](GIT_HISTORY_CLEANUP.md) — the cleaned history and how to apply it
* [`TEST_REPORT.md`](TEST_REPORT.md) — what was verified and what is still open
