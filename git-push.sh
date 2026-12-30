#!/usr/bin/env bash
# Commit everything with an auto-generated message and push.   Optional: bash git-push.sh "my own message"
set -euo pipefail
cd "$(git -C "$(dirname "$0")" rev-parse --show-toplevel)"
b=$(git rev-parse --abbrev-ref HEAD)
git add -A
# secrets and data never go to git, even if someone force-added them
bad=$(git diff --cached --name-only --diff-filter=AM | grep -E '(^|/)\.env$|^data/|^backups/' || true)
if [ -n "$bad" ]; then
  echo "!! Refusing to commit these files, unstage them first:" >&2
  echo "$bad" >&2
  exit 1
fi
if git diff --cached --quiet; then echo "==> Nothing new to commit"; else
  if [ -n "${1:-}" ]; then msg="$1"; else
    added=$(git diff --cached --name-status | grep -c '^A' || true)
    mod=$(git diff --cached --name-status | grep -c '^M' || true)
    del=$(git diff --cached --name-status | grep -c '^D' || true)
    areas=$(git diff --cached --name-only | awk -F/ 'NF>1{print $1} NF==1{print "root"}' | sort | uniq -c | sort -rn | head -3 | awk '{print $2}' | paste -sd, - | sed 's/,/, /g')
    msg="update ${areas}: ${added} added, ${mod} modified, ${del} deleted ($(date '+%Y-%m-%d %H:%M'))"
  fi
  git commit -q -m "$msg"
  echo "==> Committed: $msg"
fi
echo "==> Pushing $b"
git push -u origin "$b"
echo "==> Push done"
