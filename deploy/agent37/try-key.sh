#!/usr/bin/env bash
# does this Supabase key do its job? VAL holds the key (never an argument, so it isn't in the process list), $1 is its
# setting's name and $2 the project's address. The exit code is the answer. When it's no, one line says why, by the
# key's shape and Supabase's answer: never the key or any part of it.
set -uo pipefail
export LC_ALL=C
no() { echo "$1"; exit 1; }
case "$VAL" in
  *$'\xe2\x80\xa2'* | *$'\xe2\x97\x8f'* | *'***'*) no "it's the hidden version, with dots in place of the key: use Supabase's Copy API key button" ;;
  *$'\n'*) no "it has $(printf '%s\n' "$VAL" | wc -l) lines, and a key is one line: something else was pasted with it" ;;
  *[![:graph:]]*) no "it has a space or another character that isn't part of a key (${#VAL} characters long)" ;;
  sb_secret_* | eyJ*) ;;
  sb_publishable_*) [ "$1" = SUPABASE_SERVICE_ROLE_KEY ] && no "it's the public key, not the secret one" ;;
  *) no "it doesn't start like a Supabase key (${#VAL} characters long)" ;;
esac
out=$(mktemp); trap 'rm -f "$out"' EXIT
ask() { printf 'header = "apikey: %s"\nheader = "Authorization: Bearer %s"\n' "$VAL" "$VAL" | curl -sS --max-time 20 -o "$out" -w '%{http_code}' -K - "$1" 2>/dev/null; }
case "$1" in
  SUPABASE_SERVICE_ROLE_KEY)
    code=$(ask "$2/rest/v1/profiles?select=id&limit=1")
    grep -qE '^\[\{"id":"[0-9a-f-]{36}"\}\]' "$out" || no "Supabase answered $code to it (${#VAL} characters long)" ;;
  NEXT_PUBLIC_SUPABASE_ANON_KEY)
    code=$(ask "$2/auth/v1/settings")
    grep -q '"external"' "$out" || no "Supabase answered $code to it (${#VAL} characters long)" ;;
esac
exit 0
