#!/usr/bin/env bash
# Pull the latest code (keeps your local changes safe).
set -euo pipefail
cd "$(git -C "$(dirname "$0")" rev-parse --show-toplevel)"
b=$(git rev-parse --abbrev-ref HEAD)
stashed=0
if [ -n "$(git status --porcelain)" ]; then git stash push -u -m "git-pull.sh auto-stash" >/dev/null; stashed=1; fi
echo "==> Pulling $b"
if ! git pull --rebase origin "$b"; then
  [ $stashed = 1 ] && git stash pop || true
  echo "!! Pull failed: resolve conflicts, then run scripts/git/git-pull.sh again" >&2; exit 1
fi
if [ $stashed = 1 ]; then git stash pop || { echo "!! Your changes conflict with the pulled code: fix the files" >&2; exit 1; }; fi
echo "==> Pull done"
