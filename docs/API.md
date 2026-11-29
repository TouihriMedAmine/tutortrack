# TutorTrack — API Contract

Personal tutoring tracker. Backend runs on the tutor's PC; Android + iOS apps talk to it.

- Base URL: `http://<server-ip>:4000/api` (the mobile app lets the user edit this in Settings)
- Content type: `application/json` unless stated otherwise (uploads use `multipart/form-data`)
- Auth: `Authorization: Bearer <token>` (JWT, HS256, 30 day expiry). All routes except
  `POST /auth/login` and `GET /health` require a valid token.
- All timestamps are ISO-8601 strings in UTC. `created_at` etc. are set by the server.
- Money is stored as an integer number of minor units (e.g. `25000` = 250.00 MAD).
- Errors: non-2xx with body `{ "error": "human readable message" }`.

## Roles

| Role       | Can do |
|------------|--------|
| `moderator`| everything: create student/parent accounts, link them, log sessions, log payments, publish homework, review homework photos, browse all data |
| `parent`   | read-only view of their own children's sessions, balance and homework; receive payment-due notifications |
| `student`  | see own sessions, see own homework, upload photos of completed work, receive homework reminders |

The first `moderator` account is created by the bootstrap script (see README).

---

## Data model

```ts
type Role = 'moderator' | 'student' | 'parent';
type HomeworkStatus = 'assigned' | 'submitted' | 'approved' | 'rejected';
type SessionStatus = 'planned' | 'done' | 'cancelled';

interface User {
  id: number;
  email: string;
  full_name: string;
  role: Role;
  phone: string | null;
  locale: 'fr' | 'en';
  push_token: string | null;
  created_at: string;
}

interface Session {
  id: number;
  student_id: number;
  subject: string;
  scheduled_at: string;      // ISO datetime
  duration_min: number;
  status: SessionStatus;
  notes: string | null;
  created_at: string;
}

interface Payment {
  id: number;
  student_id: number;
  amount_cents: number;
  sessions_count: number;    // sessions covered by this payment
  paid_at: string;
  method: 'cash' | 'transfer' | 'other';
  note: string | null;
  created_at: string;
}

interface Homework {
  id: number;
  student_id: number;
  title: string;
  instructions: string | null;
  due_at: string | null;
  assigned_at: string;
  status: HomeworkStatus;
  submitted_at: string | null;
  reviewed_at: string | null;
  reviewer_note: string | null;
  created_at: string;
}

interface HomeworkPhoto {
  id: number;
  homework_id: number;
  file_name: string;
  uploaded_at: string;
  url: string;               // absolute URL to the stored file
}

interface Notification {
  id: number;
  user_id: number;
  kind: 'homework_daily' | 'payment_due' | 'homework_new' | 'homework_reviewed' | 'session_planned' | 'info';
  title: string;
  body: string | null;
  data: Record<string, unknown> | null;
  read_at: string | null;
  created_at: string;
}

interface Balance {
  student_id: number;
  bought: number;            // sessions paid for
  used: number;              // sessions with status 'done'
  remaining: number;         // bought - used
  threshold: number;         // warn the parent when remaining <= threshold (default 2)
  amount_cents_paid: number;
}
```

---

## Endpoints

### Health

`GET /health` → `{ "ok": true, "time": "..." }` (no auth)

### Auth

`POST /auth/login`

```jsonc
// request
{ "email": "amine@example.com", "password": "secret" }
// 200
{ "token": "<jwt>", "user": { ...User } }
```

`GET /auth/me` → `{ "user": { ...User } }`

`PATCH /users/me` — update own profile. Body may contain any of:
`full_name`, `phone`, `locale` (`'fr' | 'en'`), `push_token` (Expo push token), `password`.
Returns `{ "user": { ...User } }`.

### Users (moderator only, except `PATCH /users/me`)

`GET /users?role=student|parent|moderator` → `{ "users": [ ...User ] }`
(without `role` returns all; students include `parent_ids: number[]`)

`GET /users/:id` → `{ "user": { ...User }, "parent_ids": number[], "student_ids": number[] }`

`POST /users` — create a student or parent account.

```jsonc
// request
{ "email": "...", "password": "...", "full_name": "...", "role": "student",
  "phone": "0600000000", "parent_id": 12 }   // parent_id optional: link a new student to a parent
// 201
{ "user": { ...User } }
```

`PATCH /users/:id` — update `full_name`, `phone`, `role`, `password`, `archived`.
Returns `{ "user": { ...User } }`.

`DELETE /users/:id` — archive (soft delete) the user; returns `{ "ok": true }`.
Refuse to archive the last remaining moderator (403).

### Parent ⇄ student links (moderator only)

`POST /links` — `{ "parent_id": 12, "student_id": 34 }` → `{ "link": { "id": 1, "parent_id": 12, "student_id": 34 } }`

`DELETE /links/:id` → `{ "ok": true }`

A parent account may have several students; a student may have several parents.

### Sessions

`GET /sessions`

- `?student_id=<id>` — moderator only
- `?from=<iso>&to=<iso>` — optional range on `scheduled_at`
- `?mine=true` — moderator: all sessions; student: own; parent: own children
- Returns `{ "sessions": [ ...Session ] }` sorted by `scheduled_at` ascending.

`POST /sessions` (moderator) — `{ "student_id", "subject", "scheduled_at", "duration_min"?, "status"? }`
→ `201 { "session": { ...Session } }`

`PATCH /sessions/:id` (moderator) — any of `subject`, `scheduled_at`, `duration_min`, `status`, `notes`
→ `{ "session": { ...Session } }`

`DELETE /sessions/:id` (moderator) → `{ "ok": true }`

### Payments (moderator only)

`GET /payments?student_id=<id>` → `{ "payments": [ ...Payment ] }` (student sees own, parent sees children)

`POST /payments` — `{ "student_id", "amount_cents", "sessions_count", "paid_at"?, "method"?, "note"? }`
→ `201 { "payment": { ...Payment } }`

`DELETE /payments/:id` → `{ "ok": true }`

`GET /students/:id/balance` → `{ "balance": { ...Balance } }`
- moderator, the student themselves, or one of their parents may read it.

### Homework

`GET /homework`

- `?student_id=<id>` — moderator only
- `?status=assigned|submitted|approved|rejected`
- `?scope=mine` — student: own; parent: own children
- Returns `{ "homework": [ ...Homework ] }` newest first.

`POST /homework` (moderator) — `{ "student_id", "title", "instructions"?, "due_at"? }`
→ `201 { "homework": { ...Homework } }`.
Also creates a `homework_new` notification for the student (and a push).

`PATCH /homework/:id` (moderator) — any of `title`, `instructions`, `due_at`, `student_id`
→ `{ "homework": { ...Homework } }`

`DELETE /homework/:id` (moderator) → `{ "ok": true }`

`POST /homework/:id/photos` — multipart form, field name `file`, plus optional `file`
(one or more files may be sent under the same field). Student uploads a photo of the
completed work. On success the homework `status` becomes `submitted` and `submitted_at` is set.
→ `201 { "photos": [ ...HomeworkPhoto ] }`

`GET /homework/:id/photos` → `{ "photos": [ ...HomeworkPhoto ] }`

`POST /homework/:id/review` (moderator) — `{ "decision": "approve" | "reject", "note"?: "..." }`

- approve → `status = 'approved'`, `reviewed_at` set
- reject → `status = 'rejected'`, `reviewed_at` set, and the student is notified so they
  can upload new photos

→ `{ "homework": { ...Homework } }` plus a `homework_reviewed` notification for the student.

### Notifications

`GET /notifications` — the caller's own, newest first → `{ "notifications": [ ...Notification ] }`

`GET /notifications/unread-count` → `{ "count": 3 }`

`POST /notifications/read-all` → `{ "ok": true }`

`POST /notifications/:id/read` → `{ "notification": { ...Notification } }`

### Uploads

`POST /upload` — multipart, field `file`. Any image. → `201 { "url": "http://host/uploads/<name>" }`

Files are served statically at `GET /uploads/<file-name>`.

---

## Server-side scheduled jobs

The server runs an in-process scheduler (no external cron needed). Times are in the
server's `TZ` (default `Africa/Casablanca`), configurable with the `TZ` env var.

1. **Daily homework reminder — 19:00.**
   For every homework with `status = 'assigned'` (not submitted yet), send the student one
   `homework_daily` reminder: *"Il te reste du travail à envoyer" / "You still have work to
   submit"*. It stops as soon as the student submits a photo (status becomes `submitted`).
   At most one reminder per student per day — enforced with a unique dedupe key
   `homework_daily:<homework_id>:<YYYY-MM-DD>`.

2. **Payment threshold watch — 19:05.**
   For every student whose `remaining <= threshold` (default `2`) and `remaining > 0`,
   notify every linked parent with a `payment_due` notification
   (*"Il reste 2 séances" / "2 sessions remaining — time to top up"*).
   Dedupe key `payment_due:<student_id>:<remaining>:<YYYY-MM-DD>` so the parent is
   reminded at most once per day, and only once per distinct remaining count.

3. Push delivery: every notification created server-side is also sent through
   **Expo Push Notifications** to the target user's `push_token` (when present).
   The in-app `notifications` list is the source of truth, so push is a nice-to-have.
