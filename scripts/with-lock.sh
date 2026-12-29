#!/usr/bin/env bash
# Run a heavy command (clean, build, test, migration, Docker rebuild, browser run) under the one shared lock.
#   bash scripts/with-lock.sh <label> -- <command...>
# Claude Code, Codex CLI and Antigravity all use this. A lock is taken over only when its owner process
# certainly no longer exists (scripts/alive.sh).
set -uo pipefail
source "$(dirname "$0")/alive.sh"
LOCK=${HEAVY_LOCK:-/private/tmp/claude-501/heavy.lock}
OWNER=$LOCK.owner
label=${1:?label}; shift; [ "${1:-}" = "--" ] && shift
mkdir -p "$(dirname "$LOCK")"
# Fair scheduling: backend tests, builds and rebuilds queue with priority. While such a job waits (live pid in
# $PRIO), ordinary jobs (vitest, tsc, eslint, captures) let it go first instead of starving it.
PRIO=${LOCK%.lock}.priority
case "$label" in backend-test*|build*|rebuild*|deploy*) priority=1;; *) priority=0;; esac
if [ "$priority" = 1 ]; then echo "$$ $label" > "$PRIO"; fi
waited=0
until { if [ "$priority" = 0 ]; then pp=$(awk 'NR==1{print $1}' "$PRIO" 2>/dev/null); [ -z "$pp" ] || [ "$pp" = "$$" ] || ! alive "$pp"; fi; } && mkdir "$LOCK" 2>/dev/null; do
  pid=$(awk 'NR==1{print $1}' "$OWNER" 2>/dev/null)
  if [ -n "$pid" ] && ! alive "$pid"; then
    echo "stale lock from dead pid $(cat "$OWNER"): taking over" >&2
    rm -f "$OWNER"; rmdir "$LOCK" 2>/dev/null; continue
  fi
  # A lock directory without owner file whose holder died before writing it: take over after 60 s.
  if [ -z "$pid" ] && [ ! -e "$OWNER" ] && [ -d "$LOCK" ] && [ -n "$(find "$LOCK" -maxdepth 0 -mmin +1 2>/dev/null)" ]; then
    echo "stale lock without owner: taking over" >&2; rmdir "$LOCK" 2>/dev/null; continue
  fi
  [ $((waited % 300)) -eq 0 ] && echo "waiting for lock held by: $(cat "$OWNER" 2>/dev/null || echo 'unknown (no owner file)')" >&2
  sleep 5; waited=$((waited + 5))
done
echo "$$ $label $(date '+%H:%M')" > "$OWNER"
[ "$priority" = 1 ] && [ "$(awk 'NR==1{print $1}' "$PRIO" 2>/dev/null)" = "$$" ] && rm -f "$PRIO"
trap 'rm -f "$OWNER"; rmdir "$LOCK" 2>/dev/null' EXIT
trap 'exit 130' INT TERM
"$@"
