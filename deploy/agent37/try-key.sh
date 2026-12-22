#!/usr/bin/env bash
# does this Supabase key do its job? VAL holds the key (never an argument, so it isn't in the process list), $1 is its
# setting's name and $2 the project's address. Prints nothing of either; the exit code is the answer.
set -uo pipefail
ask() { printf 'header = "apikey: %s"\nheader = "Authorization: Bearer %s"\n' "$VAL" "$VAL" | curl -sS --max-time 20 -K - "$1" 2>/dev/null; }
case "$1" in
  SUPABASE_SERVICE_ROLE_KEY) ask "$2/rest/v1/profiles?select=id&limit=1" | grep -qE '^\[\{"id":"[0-9a-f-]{36}"\}\]' ;;
  NEXT_PUBLIC_SUPABASE_ANON_KEY) ask "$2/auth/v1/settings" | grep -q '"external"' ;;
  *) exit 0 ;;
esac
