# TutorTrack — production security audit

**Date:** 2026-12-04
**Scope:** the mobile app (`mobile/`), the API (`server/`), the deployment
(`deploy/`), the CI workflow (`.github/workflows/ios-ipa.yml`) and the git
history of `github.com/TouihriMedAmine/tutortrack`.
**Backend under audit:** the already-hosted instance at
`https://tutortrack.enzonic.dev/api` — it was **not** rebuilt, replaced or
modified during this audit.

No secret is reproduced in this document. The exposed credential is referred to
by name only.

---

## 1. Verdict

| Area | State |
|---|---|
| Credential storage (server side) | **Good** — no hardcoded password anywhere; the moderator password comes from the environment |
| Password hashing | **Good** — bcrypt, 10 rounds |
| Session tokens | **Good** — JWT, HS256, 30-day expiry, role re-read from the database on every request |
| Authorisation | **Good** — role and ownership checks on every data route; the last moderator cannot be demoted or archived |
| Upload handling | **Good** — image MIME allowlist, 10 MB cap, randomised filenames |
| Git history | **1 exposure, cleaned and ready to apply** — needs your approval to force-push |
| Login brute-force | **Open finding** — no rate limiting on `/auth/login` |
| CORS | **Open finding** — every origin is accepted |
| Secret in the boot log | **Open finding** — a generated first-boot password is printed to the panel console |
| Client-side token storage | **Fixed in this cycle** — keystore + Android auto-backup disabled |

---

## 2. Findings

Severity is judged for this deployment: four private phones, one tutor, one
hosted API, no public exposure of the app itself.

### F-1 — Exposed moderator password in the public git history — **Critical, remediation prepared**

**What:** the moderator password was written literally in
`mobile-releases/TEST_REPORT.md`, in a **public** repository. It is present in
four commits:

| Commit | Date | File |
|---|---|---|
| `b70c206` | 2026-12-01 | `mobile-releases/TEST_REPORT.md` |
| `c9349cd` | 2026-12-01 | `mobile-releases/TEST_REPORT.md` |
| `bd41e15` | 2026-12-01 | `mobile-releases/TEST_REPORT.md` |
| `adc8ee3` | 2026-12-01 | `mobile-releases/TEST_REPORT.md` |

**State today:** the file at the tip of `master` no longer contains it (the
line now reads `password = (Read-Host -AsSecureString)`). The history still
carries it, and the password has **not been rotated yet** — that is the
outstanding action in F-2.

**Remediation prepared and verified** — see
[`GIT_HISTORY_CLEANUP.md`](GIT_HISTORY_CLEANUP.md). The cleaned history is
already built locally on the branch `cleanup-verify` (13 commits, identical
content to `master`, zero matches in a full scan); applying it needs one
approved force-push.

**Important:** rotating the password is what actually protects the account.
Cleaning the history removes the copy, but GitHub keeps unreachable commits
addressable by their SHA for a while, and anyone who cloned the repository in
the meantime already has it. Do both.

### F-2 — Moderator password rotation — **Done in code, awaiting the panel action**

**Verified:** the server never holds a hardcoded password.

* `server/src/moderator.ts` reads `MODERATOR_EMAIL`, `MODERATOR_PASSWORD` and
  `MODERATOR_NAME` from the process environment.
* `MODERATOR_PASSWORD` is the **only** source of the moderator password. If it
  is absent, a random password is generated (24 cryptographic bytes,
  base64url) — never a constant.
* When `MODERATOR_PASSWORD` is set and the account already exists, the boot
  routine **re-hashes it into the account**, so changing the variable and
  restarting the server *is* the rotation.
* `server/src/scripts/bootstrap.ts` takes the same three values from the
  environment or from command-line flags — no defaults.
* `server/.env.example` ships empty values.

**Manual action required** — set a new `MODERATOR_PASSWORD` in the Enzo panel
and restart the server. Exact steps in
[`ENVIRONMENT_VARIABLES.md`](ENVIRONMENT_VARIABLES.md).

### F-3 — No rate limiting on the login endpoint — **Medium**

`POST /api/auth/login` compares the submitted password with bcrypt and
returns `401 Invalid email or password`. There is no attempt counter, no
delay and no lockout, so the endpoint can be brute-forced online.

**Why it is not rated high here:** the API is not indexed, is not advertised
beyond the app, and the moderator account is the only privileged one. The
impact of a successful guess is total (read and write every user's data).

**Recommended patch** (not applied — the brief forbids rebuilding the
backend, and this needs a redeploy): a small in-memory limiter on the login
route, keyed by IP + email, e.g. 10 failures per IP per 15 minutes, returning
`429`. The rate limiter needs no new dependency and no database change.

**Interim mitigation:** rotate the password to a long random value, so an
online guess is infeasible.

### F-4 — CORS accepts every origin — **Low**

`server/src/app.ts` calls `cors()` with no allowlist, so any web origin may
call the API from a browser.

**Why it is low:** the API authenticates with a `Bearer` token in the
`Authorization` header, never with cookies, so a browser cannot make the
browser attach a victim's session to a cross-site request. The mobile apps are
not browsers and ignore CORS entirely. The exposure is that a malicious
web page could call the API *if it obtained a token* — which it cannot.

**Recommended patch** (needs a redeploy): restrict the origin to the app's own
web build, e.g. `cors({ origin: [/^https:\/\/([a-z0-9-]+\.)*tutortrack\.enzonic\.dev$/] })`,
or keep it open and document it, which is what happens today.

### F-5 — A generated password is printed to the server log — **Low**

`server/src/moderator.ts` prints the generated first-boot password to stdout
and writes it to `data/initial-moderator.txt`.

**When it happens:** only on a *fresh* database **and** only when
`MODERATOR_PASSWORD` is not set. In the current deployment the variable is
set, so this path never runs.

**Recommended patch** (needs a redeploy): stop printing the password; print
only the path of the file that holds it.

### F-6 — Client-side token storage — **Fixed in this cycle**

The session token is a 30-day bearer credential for the whole API. It used to
be stored with `AsyncStorage`, which is a plain file inside the app sandbox,
and the Android manifest had `android:allowBackup="true"`, so the app's data —
including that token — was eligible for the device's cloud backup.

**Fixed:**

* `expo-secure-store` (`~58.0.3`) now holds the token: the **Keychain** on
  iOS, and on Android **AES-GCM ciphertext in the app's private preferences,
  with the AES key generated in and held by the Android keystore**
  (`expo-secure-store`'s `AESEncryptor`). Implementation:
  `mobile/src/lib/token-storage.ts`.
* A token written by an earlier build is migrated into the keystore on the
  next start and the plain copy is deleted.
* If the keystore is unavailable (a device policy can block it), the app falls
  back to `AsyncStorage` so it never breaks.
* `android.allowBackup` is now `false` in `mobile/app.json`, so the app's data
  is no longer copied into the device's cloud backup.

### F-7 — Uploaded files are served without authentication — **Low, accepted**

`GET /uploads/<file>` is static and unauthenticated. The filenames are
`${timestamp}-${6 random bytes}${ext}` — 48 bits of randomness, so the URLs
are not guessable, and the files are the students' homework photos.

**Why it is accepted:** the app has to render the photo from an `<Image>` tag
on Android and iOS, where attaching an `Authorization` header to an image
request is awkward; protecting the route would mean signed URLs.

**Residual risk:** anyone who obtains a photo URL can view that photo. The
URLs are only shared inside the app, but they can be copied out of the app or
seen by a proxy.

**Recommended patch** (needs a server change): signed, expiring URLs
(`/uploads/<file>?exp=…&sig=…`), with the signature computed from the JWT
secret. The app then keeps working unchanged.

### F-8 — `trust proxy` is unconditional — **Informational**

`app.set('trust proxy', true)` makes Express believe every request arrived
over TLS from a trusted proxy. Behind Cloudflare that is correct. The server
is only reachable through the Cloudflare proxy and the Enzonic port, so it is
acceptable — but it should be documented next to the panel's port settings.

### F-9 — The JWT secret may be generated rather than supplied — **Informational**

`server/src/config.ts` uses `JWT_SECRET` when it is set and otherwise
generates a strong secret on first boot and persists it next to the database
with mode `0600`. That is why sessions survive restarts without anyone
managing a secret by hand — but the secret then lives on the host's disk
rather than in the panel.

**Recommended:** set `JWT_SECRET` in the panel and delete the generated
`.jwt-secret` file, so the secret is managed with the other variables. Not
urgent: the generated secret is 48 random bytes.

### F-10 — Dependency advisories — **Informational**

`npm audit` in `mobile/` reports **3 moderate** advisories, all in the Expo
**command-line** chain (`expo`, `@expo/fingerprint`, `minimatch`). The only
offered fix is a downgrade to Expo SDK 52, which would break the project. The
CLI is a build-time tool: none of these packages are compiled into the APK or
the IPA, so they are not part of the shipped attack surface. Accepted.

The server has no reported advisories.

---

## 3. What was checked and found clean

| Check | Result |
|---|---|
| Password hashing | bcrypt, cost 10 (`server/src/auth.ts`) |
| Token signing | HS256, explicit algorithm allowlist on verify, 30-day expiry |
| Token verification | the role and the archived flag are re-read from the database on **every** request, so a demotion or an archive takes effect immediately |
| Password hash exposure | `toUser()` never serialises `password_hash` — no response body contains it |
| Role checks | every moderator-only route uses `requireRole('moderator')` |
| Object-level access | `canViewStudent()` / `visibleStudentIds()` guard the sessions, homework, payments and balance routes; `GET /users/:id` allows only the moderator, the user, a linked parent or a linked child |
| Last-moderator protection | the last active moderator cannot be demoted or archived |
| Upload validation | MIME allowlist (images only), 10 MB per file, 8 files per request, randomised filename, sanitised extension |
| SQL | every statement is parameterised; no string-built SQL |
| Debug endpoints | none — the only unauthenticated route is `/health`, which returns `{ok, time}` and nothing else |
| Error responses | unexpected errors are logged server-side and answered with a generic `500`; stack traces are never sent to the client |
| Server-only secrets in the app | none — the app contains no API key, no server password and no `EXPO_ACCESS_TOKEN`; the only value in the bundle is the public API URL |
| `x-powered-by` | disabled |
| Request body size | capped at 2 MB for JSON and form bodies |
| The hosted backend | runs exactly the code in this repository: the committed `deploy/tutortrack-server.tar.gz` was built from the same commit as the last change to `server/src` (`ed70a6b`), and the panel's startup command re-downloads that archive on every boot |
| Git history, other secret types | scanned every commit in the repository for private keys, `ExponentPushToken[...]`, AWS keys, Google API keys, Slack and GitHub tokens, `.env` files, keystores, `.p12`, `.p8` and signed binaries — **none** except the one moderator password |
| Binaries in git | none — the APK, AAB, `.ipa` and the keystore are gitignored |

---

## 4. Items that need a decision from you

| # | Item | Why it is not done here |
|---|---|---|
| 1 | Apply the git-history cleanup | needs an explicit approval for the force-push — [`GIT_HISTORY_CLEANUP.md`](GIT_HISTORY_CLEANUP.md) |
| 2 | Rotate the moderator password in the Enzo panel | the panel is not reachable from here — [`ENVIRONMENT_VARIABLES.md`](ENVIRONMENT_VARIABLES.md) |
| 3 | Add login rate limiting | would require rebuilding and redeploying the backend, which the brief forbids |
| 4 | Restrict CORS | same reason |
| 5 | Set `JWT_SECRET` in the panel | panel action only |
