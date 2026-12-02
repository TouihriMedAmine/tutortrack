# TutorTrack — iOS build (free route, no App Store)

The iOS half of the private deployment. **No Apple Developer Program, no
$99/year, nothing published to the App Store.** The app is built as an
**unsigned `.ipa`** on GitHub's macOS runners (free and unlimited for public
repositories) and signed on your own Windows PC with a **free Apple ID**.

| Step | State |
|---|---|
| Expo account | **done** — `touihrimedamine` (sign-in via GitHub) |
| Project linked | **done** — ID `a2072b34-a3a9-4538-9469-21b42ea40d5c`, in `mobile/app.json` |
| Organisation | **done** — `tutortrack`, owner of the project |
| The `.ipa` build | **done** — `.github/workflows/ios-ipa.yml` builds it on a macOS runner, unsigned |
| Apple Developer Program | **not needed** — this route never touches it |
| Signing on the phone | **yours** — your free Apple ID, on your PC, with Sideloadly/AltStore |
| Remote push on iOS | **not possible** — the app schedules the reminders locally instead (see below) |

---

## How it works, and why it is free

An iOS app that installs on a physical iPhone has to be signed by Apple. Two
kinds of signature exist:

* **Paid** — a distribution certificate plus an ad hoc provisioning profile.
  Only Apple Developer Program members can create those, which is why EAS
  Build refuses to produce a device build without the $99 membership.
* **Free** — a *personal team* signature. Any Apple Account can create one, for
  its own devices, **from Xcode**. That signature is valid for **7 days** and
  must be renewed by re-signing.

The trick is that the *signature* is the only part that needs Apple — the
*compilation* does not. So the build runs where a macOS compiler is free
(GitHub Actions runners), with signing switched off, and the signature is
applied afterwards on your own PC by a sideloading tool.

```
GitHub Actions (macOS runner)     your Windows PC                  the iPhone
──────────────────────────        ───────────────                  ─────────
expo prebuild --platform ios
xcodebuild  (unsigned, device)
zip  →  TutorTrack-1.0.0.ipa
                    ── download ──▶ Sideloadly
                                    + your free Apple ID
                                    + the phone over USB
                                    ── install ─────────────▶  TutorTrack
```

The workflow holds **no secrets**: no Apple ID, no certificate, no
provisioning profile. Nothing about your Apple Account ever touches the
repository or the CI.

---

## Step 1 — build the `.ipa`

The built file is already in this folder:

```
mobile-releases/ios/TutorTrack-1.0.0.ipa   17 340 253 bytes (16.5 MB)
sha256: bf37bcca1098ee3edf1562ef3e2f3c2315349d7b8f791d1ed8a41461349ed2a0
```

Check it before you sign it:

```powershell
Get-FileHash .\TutorTrack-1.0.0.ipa -Algorithm SHA256
```

The workflow runs automatically on every push to `master` that touches the
mobile app. To run it by hand:

1. Open **Actions** in the repository.
2. Pick the **iOS unsigned .ipa** workflow.
3. **Run workflow** → wait ~15–20 minutes (the first run compiles everything
   from scratch; later runs are faster).
4. When it turns green, open the run → **Artifacts** → download
   `tutortrack-ios-unsigned-ipa` → it contains `TutorTrack-1.0.0.ipa`.

From a terminal, the same thing with the GitHub CLI:

```powershell
gh run list --workflow "ios-ipa.yml" --limit 3
gh run watch <run-id>
gh run download <run-id> -n tutortrack-ios-unsigned-ipa -D .\mobile-releases\ios
```

> The artifact that was produced for this release was deleted from GitHub after
> it was downloaded, so nothing stays published on the public repository. The
> `.ipa` in this folder is the same file, byte for byte — the checksum above
> is the one the runner computed.

The build itself verifies its own output before uploading: bundle identifier,
version, minimum iOS version, that the binary is a **device** build (not a
simulator build), that the JS bundle is embedded and contains
`https://tutortrack.enzonic.dev/api`, that there is **no** `localhost` in it,
and that **no provisioning profile** is embedded (the `.ipa` must be unsigned —
Sideloadly adds the right one).

To rebuild from a clean checkout instead:

```powershell
cd mobile
npx expo prebuild --platform ios --clean --no-install
cd ios
npx pod-install
cd ..
xcodebuild -workspace ios/TutorTrack.xcworkspace -scheme TutorTrack `
  -configuration Release -sdk iphoneos -destination 'generic/platform=iOS' `
  -derivedDataPath build CODE_SIGNING_ALLOWED=NO CODE_SIGNING_REQUIRED=NO `
  CODE_SIGN_IDENTITY='' CODE_SIGN_ENTITLEMENTS='' build
```

That needs a Mac. On Windows, use the workflow.

---

## Step 2 — sign it and install it

### What you need

* The `TutorTrack-1.0.0.ipa` from step 1.
* **Your Apple ID** (the normal iCloud one is fine).
* A USB cable for the phone.
* [Sideloadly](https://sideloadly.io) (Windows, free) — or
  [AltStore](https://altstore.io) + AltServer, which renews the signature
  automatically.
* The phone on **iOS 16.4 or newer** (Expo SDK 58's minimum) with
  **Developer Mode** switched on.

### With Sideloadly

1. Install Sideloadly and open it.
2. Plug the iPhone into the PC and **trust the computer** on the phone
   (Settings → General → VPN & Device Management).
3. Drag `TutorTrack-1.0.0.ipa` onto the Sideloadly window.
4. Enter your Apple ID and password. With two-factor authentication on,
   Sideloadly asks for the code sent to your other devices — an
   **app-specific password** works too.
5. Leave the **Apple ID** mode (not *Advanced*) and press **Start**.
6. On the iPhone: **Settings → Privacy & Security → Developer Mode → on**, then
   restart and confirm.

Sideloadly keeps your session, so renewing later is just "connect the phone
and press Start again". It also has a background daemon that re-signs before
the profile expires — the computer has to be on and the phone connected.

### With AltStore (recommended for the long run)

AltStore refreshes installed apps by itself, so the weekly chore disappears:

1. Install **AltServer** on the PC and **AltStore** on the phone (AltServer
   installs it over USB the first time).
2. Keep AltServer running, on the same Wi-Fi as the phone.
3. In AltStore → **My Apps** → **+** → pick `TutorTrack-1.0.0.ipa`, sign in with
   the free Apple ID.
4. AltStore then refreshes the signature automatically before it expires.

**Free Apple Account limits** (Apple's own numbers) — they all fit this use
case:

| Limit | Free Apple Account | What it means here |
|---|---|---|
| Validity of an installed app | **7 days** | re-sign every ~6 days |
| Apps installed per device | 3 | one app — fine |
| App IDs registered at a time | 10 (each expiring after 7 days) | one app — fine |
| Devices registered at a time | 3 (each expiring after 7 days) | **your 2 iPhones fit, one slot spare** |
| Remote push notifications | **not available** | see the next section |

Both iPhones can be registered against **your** Apple Account (3 device slots),
and you re-sign both once a week. The alternative is that each person signs
with their own Apple ID.

---

## Notifications on iOS without the paid membership

Apple only allows the **push** capability for paid members, so a free Apple ID
can never receive a remote push. That is the one thing this route cannot do.

**What was done about it.** The app now schedules the two daily reminders as
**local notifications** on iOS — they need no push service, the OS keeps them
on the device and fires them even with the app closed:

| Reminder | When | Who |
|---|---|---|
| Homework to submit | **19:00** | students, one per outstanding homework |
| Sessions running low | **19:05** | parents, per child |

The wording is the same as the server's own daily jobs, and the reminders are
refreshed every time the app comes to the foreground, so they always match
what is actually outstanding. The implementation is in
`mobile/src/lib/local-reminder.ts` and
`mobile/src/components/reminder-scheduler.tsx`.

**The one caveat:** a local notification has to be *scheduled* before it can
fire, so the app must have been **opened at least once that day**. On Android
the reminder arrives by push whether the app is open or not. Everything else —
the in-app notification list, the badge, the homework and payment screens — is
identical on both platforms.

---

## Updating the app later

1. Push the change to `master` (or run the workflow by hand).
2. Download the new `TutorTrack-1.0.0.ipa`.
3. Re-install it over the old one with Sideloadly/AltStore.

Re-installing keeps the login session and the data. The Android APK is signed
with a permanent private key, so it updates in place; on iOS the signature is
renewed every week anyway, so an update costs the same effort as a renewal.

---

## If something goes wrong

| Symptom | Cause | Fix |
|---|---|---|
| The app icon is there but it will not open | the 7-day profile expired | re-sign it (Sideloadly: connect and press Start; AltStore: **Refresh All**) |
| Sideloadly asks for a 2FA code | two-factor authentication is on | use the code sent to your other device, or an app-specific password |
| The install fails with a code-signing error | the `.ipa` is not the unsigned one | re-download the artifact from the CI run and check the checksum |
| "Developer Mode" is off | required since iOS 16 | Settings → Privacy & Security → Developer Mode, then restart |
| The app installs but shows no data | the server URL is wrong | Profile → Server → `https://tutortrack.enzonic.dev/api` |

---

## What the build uses

| Item | Value |
|---|---|
| Builder | GitHub Actions, `macos-26` runner (Xcode 26.6, iOS 26.5 SDK) |
| Expo account | `touihrimedamine` (the project ID is baked in) |
| Project ID | `a2072b34-a3a9-4538-9469-21b42ea40d5c` |
| Bundle identifier | `com.tutortrack.app` |
| App version | 1.0.0 (1) |
| API base URL | `https://tutortrack.enzonic.dev/api` (inlined in the JS bundle) |
| Minimum iOS | 16.4 |
| Signing | **none in the `.ipa`** — your free Apple ID signs it on install |
| Android signature | not used by this build |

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
