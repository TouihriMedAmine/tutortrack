# TutorTrack — private distribution

Four phones, two platforms, nobody publishing anything publicly. This is the
short version of how each device gets the app.

| # | User | Platform | File | Method |
|---|------|----------|------|--------|
| 1 | Tutor (you) | iPhone | `ios/production.ipa` | Sideloadly / AltStore with a free Apple ID |
| 2 | Client | iPhone | `ios/production.ipa` | Sideloadly / AltStore with a free Apple ID |
| 3 | Student / parent | Android | `android/production.apk` | Copy the APK, install it |
| 4 | Student / parent | Android | `android/production.apk` | Copy the APK, install it |

**Cost: $0.** No Apple Developer Program, no Google Play, no store, no
subscription of any kind. The price is a weekly re-sign on the two iPhones.

---

## Android — direct install, no store, no account

The APK in `android/` is signed with a private release key and installs
directly. Nothing else is required.

1. Copy `production.apk` to the phone (USB, a cloud drive, a chat
   message — anything).
2. Open it on the phone.
3. Android asks you to allow installs from this source. Tap
   **Settings → Allow from this source**, go back, tap **Install**.
4. Open **TutorTrack**.

That prompt only appears the first time. After that the app installs and
updates like a normal app.

**Checking the file arrived intact** (optional but recommended):

```
sha256sum production.apk     # Linux
certutil -hashfile production.apk SHA256   # Windows
```

Compare the result with `android/SHA256SUMS.txt`.

Full step-by-step: [`ANDROID_INSTALLATION_GUIDE.md`](ANDROID_INSTALLATION_GUIDE.md).

### Updating later

The APK is signed with the same key every time, so a newer APK installs
**over** the old one and keeps all data and the login session. The one
requirement: never lose `mobile/credentials/tutortrack-release.keystore` and
its password. A different key would force every user to uninstall first, and
Android would refuse to update the app.

---

## iOS — free Apple ID sideloading — $0

An iOS app that runs on a physical iPhone must be signed by Apple. A **free**
Apple Account can do that for its own devices, but only through Xcode — and
Xcode needs a Mac. The workaround that keeps this at $0:

> **The compilation happens on GitHub's macOS runners, unsigned. The signature
> is applied on your own PC, with your free Apple ID, by Sideloadly or
> AltStore.**

The build is a GitHub Actions workflow (`.github/workflows/ios-ipa.yml`) that
runs on a **macOS runner** — free and unlimited for public repositories, and
this repository is public. It performs the same `expo prebuild` +
`xcodebuild` sequence a Mac would, with code signing switched **off**, and
packages the result as an unsigned `.ipa`. The workflow holds **no secrets**:
no Apple ID, no certificate, no provisioning profile. Your Apple Account is
never seen by the repository or by CI.

Full step-by-step: [`IOS_INSTALLATION_GUIDE.md`](IOS_INSTALLATION_GUIDE.md)
(how the `.ipa` is built: [`ios/README.md`](ios/README.md)).

### Install it

1. Build or download the `.ipa` (see [`ios/README.md`](ios/README.md) step 1).
2. Install [Sideloadly](https://sideloadly.io) (Windows, free) or
   [AltStore](https://altstore.io) + AltServer.
3. Plug the iPhone into the PC by USB and trust the computer on the phone.
4. In Sideloadly: drag in the `.ipa`, enter the Apple ID to sign with, tap
   **Start**. Use the *Apple ID* mode, not *Advanced*.
5. On the iPhone: **Settings → Privacy & Security → Developer Mode → on**,
   then restart the phone and confirm.

### Limits that matter here (Apple's own numbers)

| Limit | Free Apple Account | What it means here |
|---|---|---|
| Validity of an installed app | **7 days** | re-sign every ~6 days |
| Apps installed per device | 3 | one app — fine |
| App IDs registered at a time | 10 (each expiring after 7 days) | one app — fine |
| Devices registered at a time | 3 (each expiring after 7 days) | **your 2 iPhones fit, one slot spare** |
| Remote push notifications | **not available** | the app schedules the reminders locally instead |
| Who can install | devices registered to that Apple Account | you, for both iPhones |

### Renewing before it expires

Sideloadly keeps your Apple ID session, so re-installing the same `.ipa` is
just "connect the phone, run Sideloadly again" — and its background daemon
does it for you as long as the computer is on. AltStore does it automatically
while AltServer runs on a PC on the same Wi-Fi. Do it every 6 days to be safe.

Both iPhones can be registered against **your** Apple Account (3 device slots)
and you re-sign both once a week. The alternative is that each person signs
with their own Apple ID.

### Notifications without the paid membership

Apple only allows the **push** capability for paid members, so a free Apple ID
can never receive a remote push. Everything else is identical on both
platforms: the in-app notification list, the badge, the homework and payment
screens.

To keep the two daily reminders alive on iOS, the app now schedules them as
**local notifications** — no push service needed, the OS fires them even with
the app closed:

| Reminder | When | Who |
|---|---|---|
| Homework to submit | **19:00** | students, one per outstanding homework |
| Sessions running low | **19:05** | parents, per child |

The wording matches the server's own daily jobs, and the reminders refresh
every time the app comes to the foreground. The one caveat: a local
notification must be scheduled before it can fire, so the app has to have
been **opened at least once that day**. On Android the reminder arrives by
push whether the app is open or not.

---

## If you ever pay the $99/year

The free route is fully working, so this is optional — but the paid Apple
Developer Program removes the weekly ritual and unlocks remote push on iOS.

| | Free Apple ID | Apple Developer Program |
|---|---|---|
| Cost | $0 | $99 / year |
| App validity | 7 days | ~1 year |
| Re-signing | every 7 days | not needed |
| Installation | Sideloadly / AltStore | TestFlight app or direct install |
| Device registration | 3 devices / 7 days | 100 iPhones per year (ad hoc) |
| **Remote push on iOS** | **no** (local reminders instead) | **yes** |
| Install friction | re-sign every week | install once, done |

With the paid membership the `.ipa` can be built by EAS itself
(`npx eas-cli build -p ios --profile production`, the credentials are entered
in your terminal and stored in EAS's credential store) and distributed through
**TestFlight**: upload to App Store Connect, add the two iPhone owners as
internal testers, they install the free TestFlight app from the App Store and
accept the invitation. No UDID collection, no cable, no re-signing. Every
build is valid for 90 days.

The Expo side is already prepared for that route: the project is linked
(`extra.eas.projectId` is set), `app.json` declares
`ITSAppUsesNonExemptEncryption: false`, and the `production` profile is
`distribution: "store"`.

---

## What is still required from you

| # | Step | Why | Who |
|---|------|-----|------|
| 1 | Install Sideloadly (or AltStore + AltServer) on this PC | it is what signs the `.ipa` with your free Apple ID | You |
| 2 | Run the CI workflow, or download the `.ipa` from its artifact | produces the unsigned `.ipa` | Anyone — the workflow is public |
| 3 | Plug each iPhone in, sign, install | puts the app on the two iPhones | You |
| 4 | Re-sign every ~6 days | Apple's 7-day limit on free signatures | You |
| 5 | Set `EXPO_ACCESS_TOKEN` in the Enzo panel env vars | enables the server's push (Android, and iOS only if you ever pay) | You — a secret, never shared with an agent |
| 6 | Install the Android APK on the two Android phones | direct install | Anyone |
| 7 | **Rotate `MODERATOR_PASSWORD` in the Enzo panel** | the old value is in the public git history and must be considered compromised | You — a secret, never shared with an agent |
| 8 | Decide on the git-history cleanup | the old value stays readable until the history is rewritten | You |

Steps 1, 3 and 4 are the weekly ritual. Steps 5 and 7 are panel actions that
take a minute each. Steps 7 and 8 are explained in
[`SECURITY_AUDIT.md`](SECURITY_AUDIT.md) and
[`GIT_HISTORY_CLEANUP.md`](GIT_HISTORY_CLEANUP.md).

## What is **not** required

* No Apple Developer Program ($99/year).
* No Google Play Developer account — the APK installs directly.
* No publication to any store.
* No Mac — the iOS build runs on GitHub's macOS runners.
* No jailbreak on any device.
