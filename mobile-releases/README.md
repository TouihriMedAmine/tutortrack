# TutorTrack — private mobile releases

Private, store-free builds of TutorTrack for four phones: two iPhones and two
Android phones. Nothing here is published to any store. The backend is the
already-hosted one at `https://tutortrack.enzonic.dev/api` — it was **not**
rebuilt, replaced or modified for these builds.

## Status

| Platform | Artifact | State |
|---|---|---|
| Android | `android/TutorTrack-1.0.0.apk` | **Ready** — built, signed with the private release key, verified |
| Android | `android/TutorTrack-1.0.0.aab` | **Ready** — same key, for a future Play upload |
| iOS | `ios/TutorTrack-1.0.0.ipa` | **Ready** — built unsigned on a macOS runner, verified; signed on your PC with a free Apple ID |

Both platforms are done, and **neither costs anything**: no Apple Developer
Program, no Google Play account, no store, no publication. The iOS build is
unsigned on purpose — it is signed on the phone owner's own PC with a free
Apple ID, which is valid for 7 days and is renewed by the sideloading tool.
Details in [`ios/README.md`](ios/README.md) and
[`DISTRIBUTION.md`](DISTRIBUTION.md).

## What is in here

```
mobile-releases/
├─ README.md          ← this file
├─ BUILD_GUIDE.md     ← how to rebuild everything from source
├─ DISTRIBUTION.md    ← how to install on each of the four phones
├─ TEST_REPORT.md     ← what was tested, what passed, what did not
├─ android/
│  ├─ TutorTrack-1.0.0.apk    52.8 MB   install directly on a phone
│  ├─ TutorTrack-1.0.0.aab    43.4 MB   app bundle (Play Store format)
│  └─ SHA256SUMS.txt           checksums for both files
└─ ios/
   ├─ TutorTrack-1.0.0.ipa    16.5 MB   unsigned — sign it with a free Apple ID
   ├─ SHA256SUMS.txt           checksum
   └─ README.md                how to install it on the two iPhones
```

## Install in 30 seconds

**Android** — copy `android/TutorTrack-1.0.0.apk` to the phone, tap it, allow
installs from that source, done. No account, no store, no Play.

**iPhone** — download the unsigned `.ipa` from the CI run, open it with
Sideloadly (or AltStore), sign with your free Apple ID, install. No account
to create, no store, no $99 — but the signature has to be renewed every
7 days. See [`DISTRIBUTION.md`](DISTRIBUTION.md).

## Which build is this?

| | |
|---|---|
| App name | TutorTrack |
| Version | 1.0.0 (versionCode 1) |
| Package / bundle id | `com.tutortrack.app` |
| Android | minSdk 24 (Android 7.0+), targetSdk 36, ABIs `arm64-v8a` + `armeabi-v7a` |
| iOS | iOS 16.4+ |
| API base URL | `https://tutortrack.enzonic.dev/api` (baked in, HTTPS) |
| Expo project ID | `a2072b34-a3a9-4538-9469-21b42ea40d5c` (needed for push notifications) |
| Signing | private release key, `CN=Amine Touihri, OU=TutorTrack, O=TutorTrack, L=Casablanca, ST=Casablanca-Settat, C=MA` |
| Certificate SHA-256 | `cc88cd87db9fc45a5f08de6e89021a08de83079964122007134c7997be8afb8a` |

The API address can still be changed at runtime from **Profile → Server**, so
the same APK works if the server ever moves.

## Why the binaries are not in git

This repository is public. The APK, the AAB, the `.ipa` and the signing
keystore are all excluded from git (`.gitignore`), and the release key lives in
`mobile/credentials/` on the build machine only. Back that folder up somewhere
private and separate — losing it means every future APK has a different
signature, Android refuses to update the installed app, and everyone has to
uninstall and reinstall, losing their session.

## Read next

* [`BUILD_GUIDE.md`](BUILD_GUIDE.md) — rebuild the APK/AAB, build the iOS `.ipa`
* [`DISTRIBUTION.md`](DISTRIBUTION.md) — install on the four phones, push notifications
* [`TEST_REPORT.md`](TEST_REPORT.md) — what was verified and what is still open
