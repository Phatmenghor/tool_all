#!/usr/bin/env bash
# Run a heavy command (clean, build, test, migration, Docker rebuild, browser run) under the one shared lock.
#   bash scripts/with-lock.sh <label> -- <command...>
# Claude Code, Codex CLI and Antigravity all use this. A lock whose owner process has died is taken over.
set -uo pipefail
LOCK=/private/tmp/claude-501/heavy.lock
OWNER=$LOCK.owner
label=${1:?label}; shift; [ "${1:-}" = "--" ] && shift
mkdir -p "$(dirname "$LOCK")"
waited=0
until mkdir "$LOCK" 2>/dev/null; do
  pid=$(awk 'NR==1{print $1}' "$OWNER" 2>/dev/null)
  if [ -n "$pid" ] && ! kill -0 "$pid" 2>/dev/null; then
    echo "stale lock from dead pid $(cat "$OWNER"): taking over" >&2
    rm -f "$OWNER"; rmdir "$LOCK" 2>/dev/null; continue
  fi
  [ $((waited % 300)) -eq 0 ] && echo "waiting for lock held by: $(cat "$OWNER" 2>/dev/null || echo 'unknown (no owner file)')" >&2
  sleep 5; waited=$((waited + 5))
done
echo "$$ $label $(date '+%H:%M')" > "$OWNER"
trap 'rm -f "$OWNER"; rmdir "$LOCK" 2>/dev/null' EXIT
trap 'exit 130' INT TERM
"$@"
