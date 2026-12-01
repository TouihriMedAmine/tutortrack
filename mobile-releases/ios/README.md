# TutorTrack — iOS build

The Android side is done. This folder is where the iOS `.ipa` goes.

**Status: not built yet.** The Expo account and the project are ready; what is
still missing is Apple's side of it — the Apple Developer credentials — and the
build itself.

| Step | State |
|---|---|
| Expo account | **done** — `touihrimedamine` (sign-in via GitHub) |
| Project linked | **done** — ID `a2072b34-a3a9-4538-9469-21b42ea40d5c`, written to `extra.eas.projectId` in `mobile/app.json` |
| Organisation | **done** — `tutortrack`, owner of the project |
| `eas-cli` session | **done** — `eas whoami` reports `touihrimedamine` |
| Apple credentials | **not done** — yours to enter |
| The `.ipa` build | **not done** — needs the credentials above |

---

## Why it stopped here

EAS Build compiles iOS on cloud macOS. Signing a build that installs on a
physical iPhone requires a **distribution certificate** and an **ad hoc
provisioning profile**, and only paid Apple Developer Program members can
create those. A simulator build needs no Apple account, but it cannot go on a
real phone.

There is no way around this from the agent side: the Apple credentials are
never typed by an assistant, and the login is an interactive browser flow.

---

## Step 1 — Apple Developer credentials

The Expo side is done. This step is the only one that needs you.

1. Enrol in the Apple Developer Program at <https://developer.apple.com/programs>
   ($99/year) if you want a device-installable build with push notifications.
   See [`../DISTRIBUTION.md`](../DISTRIBUTION.md) for the free alternative.
2. Create the app in App Store Connect with the bundle id `com.tutortrack.app`.
3. The first EAS build asks for the Apple credentials interactively. Enter them
   in the terminal — they are never shared with the agent, and EAS stores them
   in its own secure credential store on the Expo servers.

Two things are already prepared, so EAS will not ask about them:

* **Encryption compliance** — `app.json` already sets
  `ios.infoPlist.ITSAppUsesNonExemptEncryption: false` (the app only uses
  standard HTTPS/TLS, which Apple treats as exempt). App Store Connect still
  has its own "Manage App Encryption Compliance" switch — set it to *no
  additional documentation required* when you first upload.
* **The distribution type** — the `production` profile is `distribution:
  "store"`, which is what TestFlight needs. The `preview` profile is
  `distribution: "internal"` for ad hoc sideloading.

---

## Step 2 — build the `.ipa`

```powershell
cd mobile
powershell -NoProfile -ExecutionPolicy Bypass -File scripts\build-ios-release.ps1 -Profile production
```

Or run EAS directly:

```powershell
npx eas-cli build -p ios --profile production
```

The first run asks for your Apple credentials interactively. Enter them in the
terminal — they are never shared with the agent, and EAS stores them in its own
secure credential store on the Expo servers.

Once the Apple credentials are already stored in EAS, the build can run without
any prompt:

```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File scripts\build-ios-release.ps1 -Profile production -NonInteractive
```

If you have no Apple Developer Program membership, add this to the command:

```powershell
npx eas-cli build -p ios --profile production --non-interactive --skip-credentials
```

That produces an **unsigned** `.ipa`, which still cannot be installed on a
phone without a Mac and a free Apple ID (see `../DISTRIBUTION.md`, Option A).

---

## Step 3 — download the artifact

```powershell
npx eas-cli build:download -p ios -l <build-id>
```

The build id is in the EAS output, or list them with:

```powershell
npx eas-cli build:list --platform ios --limit 5
```

Then copy the `.ipa` here:

```powershell
Copy-Item .\TutorTrack-1.0.0.ipa ..\mobile-releases\ios\TutorTrack-1.0.0.ipa
```

And record its checksum:

```powershell
Get-FileHash .\TutorTrack-1.0.0.ipa -Algorithm SHA256 |
  ForEach-Object { $_.Hash.ToLower() + "  TutorTrack-1.0.0.ipa" } |
  Out-File -Encoding ascii ..\mobile-releases\ios\SHA256SUMS.txt
```

---

## Step 4 — install it on the phones

See [`../DISTRIBUTION.md`](../DISTRIBUTION.md). In short:

* **With the $99/year Apple Developer Program** — upload to App Store Connect,
  add the testers in TestFlight, they install the TestFlight app. No weekly
  re-signing, and push notifications work.
* **Free Apple ID** — sideload with Sideloadly on Windows. The app works for
  **7 days**, then it must be re-signed. Push notifications do **not** work on
  iOS with a free Apple ID.

---

## What the build will use

| Item | Value |
|---|---|
| Expo account | `touihrimedamine` |
| Project ID | `a2072b34-a3a9-4538-9469-21b42ea40d5c` |
| Organisation | `tutortrack` |
| Build profile | `production` (see `mobile/eas.json`) |
| Bundle identifier | `com.tutortrack.app` (already in `app.json`) |
| App version | 1.0.0 (already in `app.json`) |
| API base URL | `https://tutortrack.enzonic.dev/api` (in `eas.json` for every profile) |
| Minimum iOS | 16.4 (Expo SDK 58 default) |
| Android signature | the private release key — the iOS build does not use it |

## Known iOS-specific notes

* The app handles the iOS keyboard with `KeyboardAvoidingView`
  (`behavior="padding"`) and `keyboardShouldPersistTaps`, so the keyboard
  covers no input field.
* Safe areas are handled by `react-native-safe-area-context`, so the notch and
  the home indicator do not overlap content.
* The microphone permission was removed from the Expo config, so the app does
  **not** request microphone access on iOS either.
* The Android back button is handled by React Navigation's default behaviour;
  iOS has no back button, so nothing is needed there.
