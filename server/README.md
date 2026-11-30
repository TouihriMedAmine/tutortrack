# TutorTrack — server

Self-hosted HTTP API for the TutorTrack tutoring tracker.

It is currently hosted on the Enzonic panel at **<https://tutortrack.enzonic.dev>**
(see [`../deploy/README.md`](../deploy/README.md)). The instructions below also
cover running it on a local PC, which is handy for development.

The full API contract lives in `../docs/API.md` — this server implements it exactly.

- Node's built-in `node:sqlite` (no native modules, no `better-sqlite3`)
- Express 5 + TypeScript (ESM, strict)
- JWT auth (`HS256`, 30 days), bcrypt password hashing
- In-process scheduler for the 19:00 / 19:05 daily jobs (no external cron)
- Optional Expo push notifications

---

## 1. Requirements

- **Node.js 22.5+** (Node 24 LTS recommended — `node:sqlite` is used directly)

## 2. Install

```bash
cd server
npm install
```

## 3. Configure

Copy the example file and edit it:

```bash
cp .env.example .env
```

| Variable            | Default                   | Meaning                                                            |
|---------------------|---------------------------|--------------------------------------------------------------------|
| `PORT`              | `4000`                    | HTTP port (bound on `0.0.0.0` so phones on the LAN can reach it)    |
| `JWT_SECRET`        | *(dev fallback + warning)*| Secret used to sign the JWTs — **set a long random value**         |
| `DB_PATH`           | `./data/tutortrack.db`    | SQLite file (the parent folder is created automatically)            |
| `PUBLIC_BASE_URL`   | `http://<lan-ip>:4000`    | Absolute base used to build photo URLs the phones can fetch         |
| `EXPO_ACCESS_TOKEN` | *(empty)*                 | Optional. Without it push is disabled, the server still works       |
| `TZ`                | `Africa/Casablanca`       | Timezone of the 19:00 / 19:05 scheduled jobs                        |
| `PAYMENT_THRESHOLD` | `2`                      | Overrides the `payment_threshold` setting at boot                    |

`MODERATOR_EMAIL`, `MODERATOR_PASSWORD` and `MODERATOR_NAME` are read by the
bootstrap script (or pass `--email/--password/--name` on the command line).

## 4. Create the first account (moderator)

```bash
npm run bootstrap
# or
npm run bootstrap -- --email you@example.com --password "secret" --name "Amine"
```

Idempotent: running it again prints `… already exists` and exits 0.

## 5. Run

```bash
npm run dev          # watch mode (tsx)
```

Production / standalone server:

```bash
npm run typecheck    # type check only
npx tsc -p tsconfig.build.json   # emit ./dist
npm start            # node dist/index.js
```

> `npm run build` runs `tsc -p tsconfig.json`, and the fixed `tsconfig.json` sets
> `"noEmit": true`, so it only type-checks. Use `npx tsc -p tsconfig.build.json`
> (the extra config extends `tsconfig.json` with `noEmit: false`) to produce
> `dist/` for `npm start`.

### Run it as a Windows service (optional)

```powershell
# from the server folder
npx pm2 start dist/index.js --name tutortrack
```

## 6. Let the phones reach it (LAN)

1. **Find the LAN IP** of the PC:

   ```powershell
   ipconfig            # Windows → IPv4 Address (e.g. 192.168.1.100)
   ipconfig getifaddr en0   # macOS
   hostname -I         # Linux
   ```

2. **Allow the port** through the Windows firewall (run as administrator, once):

   ```powershell
   netsh advfirewall firewall add rule name="TutorTrack" dir=in action=allow protocol=TCP localport=4000
   ```

3. **Set the public base URL** in `.env` so the photo URLs are fetchable from a
   phone: `PUBLIC_BASE_URL=http://192.168.1.100:4000`

4. In the mobile app, set the API base URL to `http://192.168.1.100:4000/api`.

> The PC and the phones must be on the same Wi-Fi. The IP can change when the
   router renews the DHCP lease — update `PUBLIC_BASE_URL` (and the app) then.

## 7. Endpoints

Everything is mounted under `/api` (the documented base URL
`http://<server-ip>:4000/api`); the same routes also answer without the prefix.
`GET /health` needs no token, every other route needs
`Authorization: Bearer <token>`.

| Method | Path                          | Who                                      |
|--------|-------------------------------|------------------------------------------|
| GET    | `/health`                     | public                                   |
| POST   | `/auth/login`                 | public                                   |
| GET    | `/auth/me`                    | any authenticated user                    |
| PATCH/POST | `/users/me`              | any authenticated user                    |
| GET    | `/users`                      | moderator                                |
| GET    | `/users/:id`                  | moderator, the user, a linked parent/child |
| POST   | `/users`                      | moderator                                |
| PATCH  | `/users/:id`                  | moderator                                |
| DELETE | `/users/:id`                  | moderator (soft delete)                   |
| POST   | `/links`                      | moderator                                |
| DELETE | `/links/:id`                  | moderator                                |
| GET    | `/sessions`                   | moderator / student / parent (scoped)    |
| POST/PATCH/DELETE | `/sessions[/:id]`  | moderator                                |
| GET    | `/payments`                   | moderator / student / parent (scoped)    |
| POST/DELETE | `/payments[/:id]`      | moderator                                |
| GET    | `/students/:id/balance`       | moderator, the student, a linked parent  |
| GET    | `/homework`                   | moderator / student / parent (scoped)    |
| GET    | `/homework/:id`               | moderator, the student, a linked parent  |
| POST/PATCH/DELETE | `/homework[/:id]`  | moderator                                |
| POST   | `/homework/:id/photos`        | the student (or moderator)               |
| GET    | `/homework/:id/photos`        | moderator, the student, a linked parent  |
| POST   | `/homework/:id/review`        | moderator                                |
| GET    | `/notifications`              | own notifications                        |
| GET    | `/notifications/unread-count` | own notifications                        |
| POST   | `/notifications/read-all`     | own notifications                        |
| POST   | `/notifications/:id/read`      | own notification                         |
| POST   | `/upload`                     | any authenticated user                    |

Errors are `{"error": "message"}` with `401` (missing/invalid token), `403`
(role or ownership), `404` (unknown id) and `400` (invalid payload).

## 8. Balances

`bought` = `SUM(sessions_count)` over the payments, `used` = number of sessions
with status `done`, `remaining = max(0, bought - used)`. The warning threshold
comes from the `settings` table (`payment_threshold`, default `2`) and can be
overridden with the `PAYMENT_THRESHOLD` env var at boot.

## 9. Scheduled jobs

Times are local to the server's `TZ` (default `Africa/Casablanca`).

| Time  | Job                                                                          |
|-------|------------------------------------------------------------------------------|
| 19:00 | `homework_daily` reminder for every homework still `assigned`               |
| 19:05 | `payment_due` for the parents of every student with `0 < remaining <= threshold` |

- Each job runs **at most once per day**: the `job_runs` table holds the unique
  `(job, day)` pair, so a server started at 20:00 catches the missed run up once
  and never spams.
- Each notification is additionally deduped through `notification_log` with the
  keys `homework_daily:<homework_id>:<YYYY-MM-DD>` and
  `payment_due:<student_id>:<remaining>:<YYYY-MM-DD>`.
- Submitting a photo sets the homework to `submitted`, which stops the reminder.

## 10. Uploads

`multer` writes the files into `server/uploads/`; they are served statically at
`GET /uploads/<file-name>`. Only images are accepted (jpeg, png, webp, heic) and
the size limit is 10 MB per file. The API returns the absolute URL built from
`PUBLIC_BASE_URL`, e.g. `http://192.168.1.100:4000/uploads/1712345-ab12.png`.

## 11. Push notifications

Set `EXPO_ACCESS_TOKEN` to enable Expo push. Without it the server logs a warning
once and keeps working — the in-app `notifications` list is the source of truth.
A student's device token is stored with `PATCH /users/me { "push_token": "…" }`.

## 12. Tests

```bash
npm run typecheck   # 0 errors
npm run smoke       # end-to-end, offline, prints "SMOKE OK"
```

`npm run smoke` boots the app in-process on an ephemeral port with a temporary
SQLite file in the OS temp folder: it creates a moderator/parent/student, links
them, logs in, logs a session and a payment and checks the balance, uploads a
homework photo, reviews it, and asserts the 401/403 access rules.

## 13. Layout

```
src/
  index.ts        boot: listen + start the scheduler
  app.ts          Express app factory (used by the smoke test)
  config.ts       env parsing, LAN IP detection, public base URL
  db.ts           node:sqlite connection, schema, helpers
  types.ts        shared types (mirrors docs/API.md)
  auth.ts         hashing, JWT, requireAuth / requireRole
  helpers.ts      row mapping, links, balance computation
  http.ts         validation helpers and the HTTP error type
  multer.ts       upload middleware (disk storage, image filter, 10 MB)
  notify.ts       createNotification() + push
  push.ts         Expo push wrapper
  scheduler.ts    19:00 / 19:05 jobs with catch-up
  routes/         auth users links sessions payments homework notifications upload
  scripts/        bootstrap.ts smoke.ts
```
