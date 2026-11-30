#!/usr/bin/env bash
# Starts the TutorTrack API. This is the command the Enzonic panel runs.
set -euo pipefail

cd "$(dirname "$0")/.."
exec node deploy/launch.mjs "$@"
