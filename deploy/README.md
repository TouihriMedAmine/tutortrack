# Deploying TutorTrack

`tutortrack-server.tar.gz` is the **production bundle** of the backend: the
compiled `server/dist/`, the production `node_modules/`, `package.json` and
the `deploy/` helper scripts. It is what gets uploaded to the host — no build
step, no toolchain, no network access to the npm registry.

It is built from `server/` with:

```bash
cd server
npm run build
npm install --omit=dev          # production dependencies only
tar -czf ../deploy/tutortrack-server.tar.gz \
    --exclude=./data --exclude=./tutortrack-server.tar.gz \
    -C <staging-dir> .
```

The archive must be regenerated (and re-uploaded) whenever `server/src/`
changes.

## Enzo / Enzonic panel servers

The Enzonic panel (a shared host) gives a server a Node.js runtime, a file
manager, an SFTP endpoint and a *startup command*. Its **console is not a
shell** — it pipes stdin to the running program — so nothing can be installed
by typing commands there. Two consequences shaped the backend:

| Panel limitation | How the backend copes |
| --- | --- |
| No shell to `npm run bootstrap` | The first moderator account is created on boot (see below). |
| No way to paste a secret into a file | The JWT signing secret is generated on first boot and persisted next to the database. |
| The public address is only known at runtime | Upload URLs are derived from the request's `Host` header. |
| The container clock is UTC, not the local zone | `UTC_OFFSET_MINUTES` pins the offset so the 19:00 job stays at 19:00 local. |

### Live address

The TutorTrack API is served at **<https://tutortrack.enzonic.dev>** (HTTPS
terminated by Cloudflare in front of the Enzonic port `25571`). The plain
`http://na-one.enzonic.com:25571` address still works but should only be used
for debugging.

### Startup command

The startup command is the only shell the host runs. This one downloads the
bundle, unpacks it and starts the API:

```bash
export PORT=${SERVER_PORT}; export PUBLIC_BASE_URL=https://tutortrack.enzonic.dev; \
  export TZ=Africa/Casablanca; cd /home/container; \
  (curl -fsSL -o tutortrack-server.tar.gz \
     https://raw.githubusercontent.com/TouihriMedAmine/tutortrack/master/deploy/tutortrack-server.tar.gz \
   || wget -qO tutortrack-server.tar.gz \
     https://raw.githubusercontent.com/TouihriMedAmine/tutortrack/master/deploy/tutortrack-server.tar.gz) \
  && tar -xzf tutortrack-server.tar.gz \
  && if [ ! -d node_modules ]; then npm install --omit=dev --no-audit --no-fund; fi \
  && exec node deploy/launch.mjs
```

- `export PORT=${SERVER_PORT}` — the panel assigns the public port.
- `export PUBLIC_BASE_URL=https://tutortrack.enzonic.dev` — the public address
  used in upload links. Leave it empty to derive it from the request host
  instead.
- `node deploy/launch.mjs` — `server/deploy/launch.mjs` probes the runtime for
  `node:sqlite` and re-execs itself with `--experimental-sqlite` when the
  host runs Node 22.5–22.12, where the module is still behind a flag.

Uploading the archive through the panel's file manager instead of fetching it
over HTTPS works too — the startup command then only needs the `tar` and
`exec node` parts.

### The first moderator account

On boot the server makes sure a moderator exists:

1. `MODERATOR_EMAIL` / `MODERATOR_PASSWORD` / `MODERATOR_NAME` from the
   panel's environment variables are used when present. Setting
   `MODERATOR_PASSWORD` again and restarting **resets** that account's
   password.
2. Without them, a random password is generated, printed to the server log
   (visible in the panel console) and written to `data/initial-moderator.txt`
   in the server's home directory.

### Environment variables

Set these in the panel (*Startup → Environment variables*):

| Variable | Purpose |
| --- | --- |
| `MODERATOR_EMAIL` | Login of the tutor account. |
| `MODERATOR_PASSWORD` | Password of the tutor account. |
| `MODERATOR_NAME` | Display name of the tutor account. |
| `UTC_OFFSET_MINUTES` | Fixed UTC offset of the server timezone, e.g. `60` for Africa/Casablanca. |
| `EXPO_ACCESS_TOKEN` | Optional. Enables Expo push notifications; without it only in-app notifications are delivered. |
| `PAYMENT_THRESHOLD` | Optional. Number of remaining sessions that triggers the parent warning (default `2`). |

`TZ` should stay `Africa/Casablanca`. The container image has no zone data, so
`Intl` silently treats it as UTC and the daily jobs would run one hour late —
`UTC_OFFSET_MINUTES=60` restores the intended behaviour. The boot log prints
the resolved offset (`[server] Timezone: …`) so a mismatch is visible at once.

`PAYMENT_THRESHOLD` is deliberately left unset: the value is a per-server
setting that can be changed from the app, and the environment variable would
overwrite it on every restart.

### Keeping the server awake for the daily jobs

The free tier can idle the container, and a hibernated container does not run
the in-process scheduler. The panel's **Schedules** page fixes that: a schedule
runs in the panel daemon, not in the container, so it can start the server even
when it is offline.

The configured schedule:

| Field | Value |
| --- | --- |
| Name | `TutorTrack daily wake` |
| Cron | `55 17 * * *` — 17:55 UTC = 18:55 Africa/Casablanca, five minutes before the reminder |
| Only when the server is online | **off** — this is what lets it start a stopped server |
| Task | *Send Power Action* → `start` |

That one action is enough: starting the container runs the startup command,
the API boots, and the scheduler arms for 19:00 local. The catch-up logic in
`server/src/scheduler.ts` also means that a job whose time has passed while
the server was down still runs exactly once that day, so a missed run is
delayed rather than lost.

## Other hosts

Any host with a shell works with the plain commands:

```bash
cd server
npm install
cp .env.example .env          # then edit .env
npm run build
npm start
```

`server/deploy/setup.sh` does the environment check and writes a `.env` with a
freshly generated `JWT_SECRET`; `server/deploy/start.sh` is the start command.
