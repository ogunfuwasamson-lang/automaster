#!/usr/bin/env bash
# a Supabase key as it was pasted (in VAL), without what came along with it: spaces, line breaks, its name, or the key
# twice. Prints the key for the deploy to keep in a variable (never to a log). When there's no single key in it, it
# prints what it was given, and try-key.sh says what's wrong with that
set -uo pipefail
export LC_ALL=C
found=$(printf '%s\n' "$VAL" | grep -oE 'sb_(secret|publishable)_[A-Za-z0-9_-]{20,}|eyJ[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+' | sort -u)
if [ -n "$found" ] && [ "$(printf '%s\n' "$found" | wc -l)" -eq 1 ]; then printf '%s' "$found"; exit 0; fi
# Supabase shows a revealed key in two pieces, and copying it as text puts a line break between them
joined=$(printf '%s' "$VAL" | tr -d '[:space:]')
if [ -z "$found" ] && [[ "$joined" =~ ^sb_(secret|publishable)_[A-Za-z0-9_-]{20,40}$ ]]; then printf '%s' "$joined"; exit 0; fi
printf '%s' "$VAL"
