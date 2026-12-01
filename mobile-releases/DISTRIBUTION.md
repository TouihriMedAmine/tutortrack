# TutorTrack — private distribution

Four phones, two platforms, nobody publishing anything publicly. This is the
short version of how each device gets the app.

| # | User | Platform | File | Method |
|---|------|----------|------|--------|
| 1 | Tutor (you) | iPhone | `ios/TutorTrack-1.0.0.ipa` | TestFlight (recommended) or Sideloadly |
| 2 | Client | iPhone | `ios/TutorTrack-1.0.0.ipa` | TestFlight (recommended) or Sideloadly |
| 3 | Student / parent | Android | `android/TutorTrack-1.0.0.apk` | Copy the APK, install it |
| 4 | Student / parent | Android | `android/TutorTrack-1.0.0.apk` | Copy the APK, install it |

---

## Android — direct install, no store, no account

The APK in `android/` is signed with a private release key and installs
directly. Nothing else is required.

1. Copy `TutorTrack-1.0.0.apk` to the phone (USB, a cloud drive, a chat
   message — anything).
2. Open it on the phone.
3. Android asks you to allow installs from this source. Tap
   **Settings → Allow from this source**, go back, tap **Install**.
4. Open **TutorTrack**.

That prompt only appears the first time. After that the app installs and
updates like a normal app.

**Checking the file arrived intact** (optional but recommended):

```
sha256sum TutorTrack-1.0.0.apk     # Linux
certutil -hashfile TutorTrack-1.0.0.apk SHA256   # Windows
```

Compare the result with `android/SHA256SUMS.txt`.

### Updating later

The APK is signed with the same key every time, so a newer APK installs
**over** the old one and keeps all data and the login session. The one
requirement: never lose `mobile/credentials/tutortrack-release.keystore` and
its password. A different key would force every user to uninstall first, and
Android would refuse to update the app.

---

## iOS — two options, both private

Apple does not allow an arbitrary `.ipa` to be installed on an iPhone without
either a paid Apple Developer Program membership or a weekly re-signing
ritual. Both routes below keep the app off the public App Store.

### Option A — free Apple ID (sideloading) — $0

Apple lets a **free** Apple Account sign apps for its own devices. The app
then works for **7 days**, after which it stops launching until it is
re-signed. No jailbreak is involved.

**Limits that matter here** (Apple's own numbers, from the membership
comparison page):

| Limit | Free Apple Account |
|---|---|
| Validity of an installed app | **7 days** |
| Apps installed per device | 3 |
| App IDs registered at a time | 10 (each expiring after 7 days) |
| Devices registered at a time | 3 (each expiring after 7 days) |
| Remote push notifications | **not available** |
| Who can install | devices registered to that Apple Account |

> **Push notifications do not work on iOS with a free Apple Account.** The
> homework reminder and the parent warning would only be visible when the app
> is opened. On Android, push works normally. If you need the 19:00 reminder
> to arrive on an iPhone, you need Option B.

**How it works**

1. You need an `.ipa` of the app. This is where it gets awkward on Windows —
   see [Option A step 1](#option-a-step-1-getting-an-ipa-on-windows).
2. Install [Sideloadly](https://sideloadly.io) (Windows, free) or
   [AltStore](https://altstore.io) + AltServer.
3. Plug the iPhone into the PC by USB and trust the computer on the phone.
4. In Sideloadly: drag in the `.ipa`, enter the Apple ID to sign with, tap
   **Start**. Use the *Apple ID* mode, not *Advanced*.
5. On the iPhone: **Settings → Privacy & Security → Developer Mode → on**,
   then restart the phone and confirm.

**Refreshing before it expires**

Sideloadly keeps your Apple ID session, so re-installing the same `.ipa` is
just "connect the phone, run Sideloadly again". AltStore does it automatically
while AltServer runs on a PC on the same Wi-Fi. Do it every 6 days to be safe.

For a second iPhone (your client's), the client's phone has to be registered
against an Apple Account. Either:

* the client uses **their own** free Apple Account and re-signs the app
  themselves every 7 days, or
* you register their phone against **your** Apple Account — but a free Apple
  Account only holds 3 device registrations at a time, and each expires after
  7 days too, so this is also a weekly chore.

#### Option A step 1: getting an `.ipa` on Windows

The honest situation, confirmed against Expo's own documentation:

* EAS Build compiles iOS on cloud macOS and signs device builds with a
  **distribution certificate** and an **ad hoc provisioning profile**. Only
  paid Apple Developer Program members can generate those. So an EAS device
  build needs the $99 membership.
* A **simulator** build needs no Apple account at all, but it cannot be
  installed on a physical iPhone.
* A free Apple Account *can* sign a development build — but only from Xcode,
  which needs a Mac.

So on Windows, without the paid membership, there are only two ways to get an
`.ipa` onto an iPhone:

1. **Build on a Mac.** Borrow or rent a Mac (a cloud Mac from a provider such
   as MacStadium or AWS EC2 Mac costs roughly $100/month and needs a 24-hour
   minimum), sign with the free Apple Account in Xcode, then Sideloadly the
   result on Windows.
2. **Pay the $99 once.** Then EAS produces the `.ipa` for you, and you can
   still choose to re-sign it with a free Apple ID if you want the 7-day
   cycle. But if you are paying anyway, use TestFlight (Option B) — it is
   strictly better.

### Option B — Apple Developer Program — $99/year — recommended

This is the cheapest option that is actually *viable* for four daily users,
because it removes the weekly ritual and unlocks push notifications on iOS.

What $99/year buys:

| | Free Apple ID | Apple Developer Program |
|---|---|---|
| Cost | $0 | **$99 / year** |
| App validity | 7 days | ~1 year |
| Re-signing | every 7 days | not needed |
| Installation | Sideloadly / AltStore | TestFlight app or direct install |
| Device registration | 3 devices / 7 days | 100 iPhones per year (ad hoc) |
| **Remote push on iOS** | **no** | **yes** |
| Install friction | re-sign every week | install once, done |

**How it works with TestFlight (the best route for four people)**

1. Enrol in the Apple Developer Program at
   <https://developer.apple.com/programs> — $99/year, individual or
   organisation. It takes a few days to be approved.
2. Create the app in App Store Connect (bundle ID `com.tutortrack.app`).
3. Build with EAS (`npx eas-cli build -p ios --profile production`). EAS
   creates the distribution certificate and the provisioning profile.
4. Upload the build to App Store Connect, wait for processing (5–10 minutes
   for the first build, longer for the first version of an app), then add the
   testers under **App Store Connect → TestFlight → Internal Testing**.
   The first upload asks about **App Encryption Compliance** — answer *no
   additional documentation required*. The app only uses standard HTTPS/TLS,
   and `app.json` already declares
   `ITSAppUsesNonExemptEncryption: false`, so this is a one-time click.
5. Each tester installs the **TestFlight** app from the App Store and
   accepts the invitation. No UDID collection, no cable, no re-signing.
6. Every build is valid for **90 days**; upload a new one before that.

Internal testing covers up to 100 App Store Connect users with no beta
review, which is exactly our case — add the client as a tester by email.

**How it works with Ad Hoc (no TestFlight, direct install)**

Register each iPhone's UDID (`npx eas-cli device:create`), build, and share
the `.ipa`. Each tester installs it with a tool like Sideloadly or Apple
Configurator. More friction than TestFlight, and every new device needs a new
build. TestFlight is the better choice here.

---

## What is still required from you

| # | Step | Why | Who |
|---|------|-----|------|
| 1 | ~~`npx eas-cli login`~~ | EAS Build needs an Expo account to run the iOS build | **done** — `touihrimedamine` |
| 2 | Apple Developer Program enrolment ($99/yr) — **only for Option B** | EAS cloud signing uses a distribution certificate that only paid members can create | You |
| 3 | `npx eas-cli build -p ios --profile production` | Produces the `.ipa` | You, in your terminal (it asks for your Apple credentials) |
| 4 | App Store Connect app + TestFlight testers | Installing on the iPhones | You |

Steps 2 and 3 are where the work stops: they need your credentials, and those
never belong to an agent. The project is already linked to the Expo account
(`extra.eas.projectId` is set), so the build itself is one command.

## What is **not** required

* No Google Play Developer account — the APK installs directly.
* No publication to any store.
* No Mac on this machine — EAS builds iOS on cloud macOS.
* No jailbreak on any device.
