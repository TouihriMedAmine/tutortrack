# TutorTrack

> Live demo & project dossier: https://touihrimedamine.github.io/portfolio/work/tutortrack/

Personal app for private tutoring. You (the **moderator**) create accounts for
your students and their parents, schedule sessions, track prepaid session
packages, publish homework, and approve the photos students send back.

The **server** is hosted on the Enzonic panel at **<https://tutortrack.enzonic.dev>**
(HTTPS in front of the Enzonic port). The **Android and iOS apps** connect to it
from anywhere; the address can still be changed from the app without a rebuild.

```
workspace/
├─ docs/API.md        # full API contract (read this before changing the server)
├─ server/            # Node + Express + SQLite API (hosted on Enzonic)
├─ mobile/            # Expo / React Native app (Android + iOS)
├─ mobile-releases/   # the signed APK/AAB + the unsigned .ipa and install guides
└─ deploy/            # production bundle + hosting notes
```

## How it works

| Role | What they get |
|------|----------------|
| **Moderator** (you) | Everything: create student/parent accounts, link them, plan sessions, record payments, assign homework, approve/reject the photos students send. |
| **Student** | Sees their sessions and homework, receives a reminder every day at 19:00 until they upload a photo of the finished work, then waits for your approval. |
| **Parent** | Follows their children's sessions and homework, and is notified as soon as **2 sessions** remain on the prepaid package. |

Notifications are stored in-app and delivered through **Expo Push
Notifications** (no FCM/APNs keys to manage). The server also runs two
scheduled jobs:

- **19:00** — homework reminder for every student whose homework is still `assigned`.
- **19:05** — payment warning for every parent whose child has ≤ 2 sessions left.

Times use the server's timezone (`TZ`, default `Africa/Casablanca`).

---

## 1. Server (hosted on Enzonic)

The API is already running at **<https://tutortrack.enzonic.dev>**. See
[`deploy/README.md`](deploy/README.md) for the panel setup, the startup command
and the environment variables.

To run it locally instead:

```bash
cd server
npm install
cp .env.example .env        # Windows: copy .env.example .env
npm run bootstrap           # creates the moderator account (see below)
npm run dev                 # http://localhost:4000
```

Production:

```bash
npm run build
npm start
```

### Create the moderator account

```bash
npm run bootstrap -- --email you@example.com --password "secret" --name "Amine Touihri"
```

or set `MODERATOR_EMAIL`, `MODERATOR_PASSWORD`, `MODERATOR_NAME` in `.env`.
The script is idempotent — running it twice does nothing the second time. On
the hosted server the same variables are set in the panel and the account is
created automatically on boot.

### Configuration (`.env`)

| Variable | Default | Meaning |
|----------|---------|---------|
| `PORT` | `4000` | HTTP port |
| `JWT_SECRET` | dev fallback | **Change this.** Signs login tokens |
| `DB_PATH` | `./data/tutortrack.db` | SQLite file (one file, easy to back up) |
| `PUBLIC_BASE_URL` | auto | Public URL used in photo links — set it to `https://tutortrack.enzonic.dev` |
| `EXPO_ACCESS_TOKEN` | empty | Optional. Only needed for Expo's *legacy* push service; the current push API works without it |
| `TZ` | `Africa/Casablanca` | Timezone for the 19:00 / 19:05 jobs |
| `UTC_OFFSET_MINUTES` | auto | Fixed offset of `TZ` in minutes — needed on hosts without zone data |
| `PAYMENT_THRESHOLD` | `2` | Sessions left before a parent is warned |

### Find the IP address the phones will use

Windows:

```powershell
ipconfig | Select-String "IPv4"
```

Linux/macOS: `hostname -I` or `ip addr`.

Let the port through the firewall (Windows, run as administrator):

```powershell
netsh advfirewall firewall add rule name="TutorTrack" dir=in action=allow protocol=TCP localport=4000
```

### Keep it running

**Windows (Task Scheduler)** — run `npm start` at logon:

```
schtasks /create /tn "TutorTrack" /sc onlogon /rl highest /tr "cmd /c cd C:\tutortrack\server && npm start"
```

**Linux (systemd)** — `/etc/systemd/system/tutortrack.service`:

```ini
[Unit]
Description=TutorTrack server
After=network.target

[Service]
WorkingDirectory=/opt/tutortrack/server
ExecStart=/usr/bin/node dist/index.js
Environment=NODE_ENV=production
Restart=always

[Install]
WantedBy=multi-user.target
```

```bash
sudo systemctl enable --now tutortrack
```

---

## 2. Mobile app (Android + iOS)

```bash
cd mobile
npm install
npx expo start
```

Scan the QR code with **Expo Go** to try it immediately (push notifications
need a real build — see below).

**Point the app at your server**: open the app → *Profile* → *Server* → enter
`https://tutortrack.enzonic.dev/api`. That is also the default, so a fresh
install works without any setup. The address is stored on the device, so you
can change it without rebuilding.

### Build the Android APK

The signed release APK is already built — see
[`mobile-releases/`](mobile-releases/README.md). To rebuild it:

```powershell
cd mobile
powershell -NoProfile -ExecutionPolicy Bypass -File scripts\build-android-release.ps1
```

That builds locally with the Android SDK (no Expo account needed), signs it with
the private release key in `mobile/credentials/`, and verifies the certificate
before it writes anything to `mobile-releases/android/`. Full details in
[`mobile-releases/BUILD_GUIDE.md`](mobile-releases/BUILD_GUIDE.md).

An EAS cloud build is also possible now that the project is linked:

```bash
cd mobile
npx eas build --platform android --profile production
```

### Build the iOS app

iOS is compiled on **GitHub's macOS runners** by the workflow
[`.github/workflows/ios-ipa.yml`](.github/workflows/ios-ipa.yml) — free and
unlimited for public repositories — and comes out as an **unsigned `.ipa`**.
The signature is applied on your own PC with a **free Apple ID** by
Sideloadly or AltStore, so there is **no Apple Developer Program, no $99/year
and nothing in the App Store**. The workflow holds no secrets at all.

```bash
# run it, then download the artifact
gh run list --workflow "ios-ipa.yml" --limit 3
gh run watch <run-id>
gh run download <run-id> -n tutortrack-ios-unsigned-ipa -D .\mobile-releases\ios
```

Then install it on the phone with [Sideloadly](https://sideloadly.io): plug
the phone in, drag the `.ipa` onto the window, enter your Apple ID, press
**Start**. A free Apple ID's signature is valid for **7 days**, so the app has
to be re-signed about once a week (Sideloadly and AltStore do that for you).
Full steps in [`mobile-releases/ios/README.md`](mobile-releases/ios/README.md).

One thing the free route cannot do: Apple only grants the push capability to
paid members, so an iPhone on a free signature receives **no remote push**.
The app therefore schedules the 19:00 homework reminder and the 19:05
low-balance warning as **local notifications** on iOS — they fire even with
the app closed, as long as the app was opened once that day. On Android the
push works normally.

If you ever decide to pay the $99/year, the Expo project is already linked,
so `npx eas build --platform ios --profile production` produces a signed build
for TestFlight. Both routes are compared in
[`mobile-releases/DISTRIBUTION.md`](mobile-releases/DISTRIBUTION.md).

### Push notifications

`expo-notifications` uses Expo's push service, so no APNs/FCM setup. It needs
a **development build** (not Expo Go) on Android — Expo Go cannot receive
remote push on Android since SDK 53. On iOS it additionally needs a paid
Apple Developer membership; without one the app falls back to the local
notifications described above.

The app asks for permission on first use; the token is stored on the account
and the server sends through it. Enable it from *Profile → Notifications*. The
Expo `projectId` is already baked into the release build; the server still
needs an `EXPO_ACCESS_TOKEN` in its environment variables for the push API.

---

## 3. Day-to-day use

**As the teacher**

1. *Profile → Server* — the hosted address `https://tutortrack.enzonic.dev/api`
   is already the default; change it only if you run your own server.
2. *Home → Manage students* — create a student, then create their parent and
   link them (or pick the parent when creating the student).
3. *Home → Schedule a session* — subject, date, duration.
4. *Home → Record a payment* — amount and how many sessions it covers.
5. *Home → Assign homework* — title, instructions, optional due date.
6. *Homework tab* — open a submitted item, look at the photos, then
   **Approve** or **Ask to redo** (with a comment).

**As the student** — open the app, read the homework, take a photo of the
work (camera or gallery), send it, wait for approval. A reminder arrives
every evening at 19:00 until the work is sent.

**As the parent** — see the children's sessions and remaining balance; a
notification arrives when only 2 sessions are left.

---

## 4. Design

The UI follows the local Apple **design** skill: real Liquid Glass
(`expo-glass-effect`, native on iOS 26+ with a blurred fallback elsewhere),
SF Symbols on iOS with Material Symbols on Android (`expo-symbols`, including
the bounce/pulse/scale symbol effects), Apple's system colours and text styles
with native tracking, and SwiftUI spring semantics translated to React Native
(`src/theme/motion.ts` computes stiffness/damping from `response` and
`dampingFraction` the same way SwiftUI does).

Interface language is **French by default with an English toggle**
(*Profile → Language*).

---

## 5. Development commands

```bash
# server
cd server
npm run typecheck   # tsc --noEmit
npm run smoke       # end-to-end API test on a temporary database
npm run bootstrap   # create the moderator account

# app
cd mobile
npx tsc --noEmit    # typecheck
npx expo start      # dev server
npx expo export --platform web   # bundle check
```

## 6. API

Full contract: [`docs/API.md`](docs/API.md). All endpoints live under
`/api`; everything except `POST /api/auth/login` and `GET /api/health`
needs `Authorization: Bearer <token>`.
