# TutorTrack — iOS build

The Android side is done. This folder is where the iOS `.ipa` goes.

**Status: not built yet.** iOS binaries cannot be compiled on Windows, and the
build needs credentials that are yours to enter. This file is the exact
procedure — three commands, two of which need you.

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

## Step 1 — log in to Expo (free account)

```powershell
cd mobile
npx eas-cli login
```

This opens a browser. Create a free account if you do not have one, then paste
the session token back into the terminal. Verify with:

```powershell
npx eas-cli whoami
```

**Expected:** your username.

---

## Step 2 — connect the project

```powershell
cd mobile
npx eas-cli init
```

This registers the project, writes `extra.eas.projectId` into `app.json`, and
creates a `projectId` on the Expo account. `eas init` may also rewrite
`app.json` — keep the `plugins` array and the `ios`/`android` blocks exactly as
they are, and commit the result.

> The `projectId` is required for **Expo push notifications** on Android. It
> also lets `eas build` work without any other change.

---

## Step 3 — build the `.ipa`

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

## Step 4 — download the artifact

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

## Step 5 — install it on the phones

See [`../DISTRIBUTION.md`](../DISTRIBUTION.md). In short:

* **With the $99/year Apple Developer Program** — upload to App Store Connect,
  add the testers in TestFlight, they install the TestFlight app. No weekly
  re-signing, and push notifications work.
* **Free Apple ID** — sideload with Sideloadly on Windows. The app works for
  **7 days**, then it must be re-signed. Push notifications do **not** work on
  iOS with a free Apple ID.

---

## Checklist before the build

| Item | Value |
|---|---|
| Bundle identifier | `com.tutortrack.app` (already in `app.json`) |
| App version | 1.0.0 (already in `app.json`) |
| API base URL | `https://tutortrack.enzonic.dev/api` (in `eas.json` for every profile) |
| Minimum iOS | 16.4 (Expo SDK 58 default) |
| Push notifications | need `extra.eas.projectId` (step 2) **and** a paid Apple Developer Program |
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
