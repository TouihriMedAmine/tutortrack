# TutorTrack — iOS installation guide

How to get TutorTrack onto the two iPhones, privately, at no cost.

**What you need**

* the unsigned `ios/production.ipa` from this folder,
* **your Apple ID** (the normal iCloud one is fine),
* a USB cable,
* [Sideloadly](https://sideloadly.io) (Windows, free) or
  [AltStore](https://altstore.io) + AltServer,
* an iPhone on **iOS 16.4 or newer**.

**What it costs:** nothing. No Apple Developer Program, no App Store, no
subscription. The trade-off is a **7-day signature** that has to be renewed
about once a week.

---

## 1. How this works

Apple requires every iOS app to be signed. Two kinds of signature exist:

| | Free Apple ID | Apple Developer Program ($99/year) |
|---|---|---|
| Cost | $0 | $99 / year |
| Validity | **7 days**, then re-sign | ~1 year |
| Remote push (APNs) | **not possible** | yes |
| Installation | Sideloadly / AltStore | TestFlight |

This project uses the free one. The `.ipa` in this folder is **unsigned on
purpose** — the signature is applied on your own PC when you install it, with
your Apple ID, and it is valid for your own devices.

```
build (GitHub runner)      your PC                     the phone
──────────────────         ─────────                  ─────────
unsigned production.ipa → Sideloadly + your Apple ID → TutorTrack
```

---

## 2. Install it with Sideloadly

1. **Install Sideloadly** from <https://sideloadly.io> and open it.
2. **Connect the iPhone** to the PC by USB and unlock it. If a prompt asks
   whether to trust the computer, tap **Trust**.
   *iTunes/Apple Devices or `adb` drivers:* Sideloadly installs what it needs;
   if the phone is not detected, open the device in
   *Settings → Privacy & Security → Developer Mode* first (step 4).
3. **Drag `production.ipa`** onto the Sideloadly window.
4. **Enter your Apple ID and password.**
   * With two-factor authentication on, Sideloadly asks for the code sent to
     your other devices — type it into the small field.
   * An **app-specific password** works too (appleid.apple.com → Sign-In →
     Security → Generate an app-specific password).
   * Use the **Apple ID** mode, not *Advanced*.
5. Press **Start**. Sideloadly asks Apple for a free development certificate
   and a provisioning profile, signs the app and installs it.
6. On the iPhone: **Settings → Privacy & Security → Developer Mode → on**,
   then restart the phone and confirm.

   Developer Mode is required since iOS 16. It only allows sideloaded apps to
   run; it does not put the phone in a state Apple considers unsafe.

7. Open **TutorTrack** and sign in.

Sideloadly keeps your Apple ID session, so renewing later is just: connect
the phone, press **Start** again.

---

## 3. Install it with AltStore (auto-renewing — recommended)

AltStore refreshes the signature by itself, so the weekly chore disappears.

1. Install **AltServer** on the PC and **AltServer**-paired **AltStore** on
   the phone (AltServer installs AltStore over USB the first time).
2. Keep AltServer running, on the same Wi-Fi as the phone.
3. In AltStore → **My Apps** → **+** → pick `production.ipa`.
4. Sign in with the same Apple ID.
5. Leave AltStore's background refresh on — it renews the signature before it
   expires.

AltStore counts as one of the three apps a free Apple ID may have on a
device; TutorTrack is the second. Fine.

---

## 4. The second iPhone

Your Apple Account may hold **3 device registrations** at a time, and each
registration expires after 7 days as well — so **both iPhones fit, with one
slot spare**. Register both against your own Apple ID and re-sign both in the
same weekly pass.

The alternative is that the client signs with **their own** Apple ID, in
which case they renew it themselves every 7 days and you never see their
credentials.

---

## 5. The 7-day renewal

A free signature is valid for 7 days. After that the app icon is still on the
home screen but the app **will not open** until it is signed again. Nothing is
lost — the data stays on the phone.

Renew it **every 6 days**, so the profile is always valid:

* **Sideloadly** — plug the phone in, open Sideloadly, press **Start**.
  (Sideloadly also has a background daemon that re-signs before the
  deadline, as long as the computer is on and the phone is connected.)
* **AltStore** — open AltStore → **My Apps** → **Refresh All**. AltServer
  must be reachable on the network at that moment.

Do both phones in the same session.

---

## 6. Notifications

Apple only grants the **push** capability to paid members, so a free-signed
iPhone cannot receive a remote push. That affects exactly one feature, and it
is worked around:

| Reminder | When | How it arrives on iOS |
|---|---|---|
| Homework still to hand in | **19:00** | a **local notification** — the app schedules it on the device |
| Sessions running low | **19:05** | a **local notification** |

A local notification needs no push service: the phone keeps it and fires it
even when the app is closed. The wording is the same as the server's own daily
jobs, and the reminders refresh every time you open the app, so they always
match the homework that is actually outstanding.

**The one caveat:** a local notification must be *scheduled* before it can
fire, so the app has to have been **opened at least once that day**. If you
open it in the morning, the 19:00 reminder will arrive.

Everything else — the in-app notification list, the badge on the tab bar, the
homework and payment screens — behaves exactly like on Android.

---

## 7. If something goes wrong

| Symptom | Cause | Fix |
|---|---|---|
| The icon is there but the app will not open | the 7-day signature expired | re-sign it (step 5) |
| Sideloadly asks for a 2FA code | two-factor authentication is on | use the code sent to your other device, or an app-specific password |
| "Developer Mode" is off | required since iOS 16 | Settings → Privacy & Security → Developer Mode, then restart |
| The install fails with a code-signing error | the `.ipa` is not the unsigned one | re-download the artifact from the CI run and compare the checksum with `ios/SHA256SUMS.txt` |
| The phone is not detected by Sideloadly | drivers | let Sideloadly install them, or re-plug the cable and unlock the phone |
| The app opens but shows no data | the server address is wrong | *Profile → Server* → `https://tutortrack.enzonic.dev/api` |
| No reminder at 19:00 | the app was not opened that day | open the app during the day; it re-schedules the reminder |

---

## 8. Updating the app later

1. Push the change to `master` — the CI workflow rebuilds the `.ipa`
   automatically (~15–20 minutes).
2. Download the new `production.ipa` from the workflow's artifact.
3. Install it over the old one with Sideloadly / AltStore, exactly like the
   first time.

The account stays signed in and the local data stays on the phone. The Android
APK is signed with a permanent key, so it updates in place; on iOS the
signature is renewed every week anyway, so an update costs the same effort as
a renewal.

---

## 9. If you ever pay the $99/year

The paid membership removes the weekly ritual and unlocks remote push on
iOS. Everything is already prepared for it: the Expo project is linked, the
encryption-compliance key is declared, and the `production` build profile is
`distribution: "store"`.

```powershell
cd mobile
npx eas-cli build -p ios --profile production
```

The first run asks for your Apple credentials interactively — enter them in
the terminal, they are stored in EAS's credential store and never shared. Then
upload the build to App Store Connect and add the two iPhone owners as
internal testers in **TestFlight**: they install the free TestFlight app from
the App Store and accept the invitation. No cable, no re-signing, and a build
is valid for 90 days.

See [`DISTRIBUTION.md`](DISTRIBUTION.md) for the full comparison.
