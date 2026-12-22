#!/usr/bin/env bash
# is the server at $1 up, and does it stay up? it has to answer /api/health three times in a row: a server that keeps
# restarting answers now and then, so one good answer proves nothing. gives up after about four minutes
set -uo pipefail
good=0
for _ in $(seq 1 "${HEALTH_TRIES:-24}"); do
  sleep "${HEALTH_PAUSE:-10}"
  body=$(curl -sS --max-time 10 "$1/api/health" 2>/dev/null) || body=""
  if [[ "$body" == *'"database":true'* ]]; then good=$((good + 1)); [ "$good" -ge 3 ] && exit 0; else good=0; fi
done
exit 1
