#!/usr/bin/env bash
# TutorTrack — one-time setup for the Enzonic panel server.
#
# Run it once from the panel console after unpacking the archive:
#     bash deploy/setup.sh
#
# It verifies the runtime, installs the production dependencies when they are
# missing, and writes a `.env` with a freshly generated JWT secret.
set -euo pipefail

cd "$(dirname "$0")/.."
APP_ROOT="$(pwd)"

echo "==> TutorTrack setup in ${APP_ROOT}"
echo "--> node: $(node -v 2>/dev/null || echo 'not found')"

if node -e "require('node:sqlite')" >/dev/null 2>&1; then
  echo "--> node:sqlite available (no flag needed)"
elif node --experimental-sqlite -e "require('node:sqlite')" >/dev/null 2>&1; then
  echo "--> node:sqlite available behind --experimental-sqlite (the launcher handles it)"
else
  echo "!! node:sqlite is NOT available on this runtime."
  echo "!! Switch the server to the Node.js 22 runtime in the Enzonic panel, then re-run this script."
  exit 1
fi

if [ ! -d node_modules ]; then
  echo "--> installing production dependencies (this can take a minute)"
  npm install --omit=dev --no-audit --no-fund
else
  echo "--> node_modules already present, skipping install"
fi

if [ ! -f .env ]; then
  SECRET="$(node -e "console.log(require('node:crypto').randomBytes(48).toString('base64url'))")"
  cat > .env <<EOF
PORT=4000
JWT_SECRET=${SECRET}
DB_PATH=${APP_ROOT}/data/tutortrack.db
PUBLIC_BASE_URL=
EXPO_ACCESS_TOKEN=
TZ=Africa/Casablanca
UTC_OFFSET_MINUTES=
PAYMENT_THRESHOLD=2
EOF
  echo "--> wrote .env with a random JWT_SECRET"
else
  echo "--> .env already exists, leaving it untouched"
fi

mkdir -p data uploads

echo "--> disk:"
df -h . 2>/dev/null | tail -n 1 || echo "   (df unavailable)"

cat <<'EOF'

==> Setup done. Two things are left:

  1. Set PUBLIC_BASE_URL in .env to the public address of this server
     (for example https://<your-server>.us.free.enzonic.com).
  2. Start it with:  bash deploy/start.sh
EOF
