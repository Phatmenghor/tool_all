#!/usr/bin/env bash
# Save progress so the next session (any account, any tool) can resume in under a minute.
#   bash scripts/checkpoint.sh done    "what you just finished"     adds to docs/HISTORY.md, sets "Last completed"
#   bash scripts/checkpoint.sh next    "the next pending task"      sets "Next pending"
#   bash scripts/checkpoint.sh running "what is running now"       (use "none" when nothing is)
#   bash scripts/checkpoint.sh blocker "what is stuck"             (use "none" when clear)
#   bash scripts/checkpoint.sh verified <name> "<result>"           records a passed check for the CURRENT code
# `verified` stores a fingerprint of the code (git HEAD + uncommitted changes). `scripts/resume.sh` says a
# check is still valid only while the fingerprint is unchanged, so finished checks are not repeated.
set -euo pipefail
cd "$(git -C "$(dirname "$0")" rev-parse --show-toplevel)"
CP=docs/CHECKPOINT.md; HIST=docs/HISTORY.md; VER=docs/.verified.tsv
agent="${AGENT:-claude}"; now=$(date '+%Y-%m-%d %H:%M')

fingerprint() { { git rev-parse HEAD; git diff HEAD -- . ':!docs' ':!*.md'; git ls-files -o --exclude-standard -- . ':!docs' ':!*.md' | sort; } | shasum | cut -c1-12; }

setfield() {  # setfield "Label" "text": replaces the line "- **Label:** ..." in the checkpoint
  python3 - "$1" "$2" "$now" "$agent" <<'PY'
import re, sys
label, text, now, agent = sys.argv[1:5]
p = "docs/CHECKPOINT.md"; s = open(p).read()
s = re.sub(r"(?m)^- \*\*" + re.escape(label) + r":\*\*.*$", lambda m: f"- **{label}:** {text}", s, count=1)
s = re.sub(r"(?m)^Updated:.*$", f"Updated: {now} by {agent}", s, count=1)
open(p, "w").write(s)
PY
}

cmd="${1:-}"; shift || true
case "$cmd" in
  done)    [ -n "${1:-}" ] || { echo "usage: checkpoint.sh done \"text\""; exit 1; }
           echo "- $now [$agent] $1" >> "$HIST"; setfield "Last completed" "$1 ($now)";;
  next)    setfield "Next pending" "${1:?text}";;
  running) setfield "Running now" "${1:?text}";;
  blocker) setfield "Blockers" "${1:?text}";;
  verified) name="${1:?name}"; res="${2:?result}"; touch "$VER"
           grep -v "^$name	" "$VER" > "$VER.tmp" || true; printf '%s\t%s\t%s\t%s\n' "$name" "$(fingerprint)" "$now" "$res" >> "$VER.tmp"; mv "$VER.tmp" "$VER"
           echo "- $now [$agent] verified $name: $res" >> "$HIST";;
  *) sed -n 2,9p "$0"; exit 1;;
esac
echo "checkpoint saved ($cmd)"

# refresh the handoff for the next session or account
command -v node >/dev/null && node "$(git -C "$(dirname "$0")" rev-parse --show-toplevel)/scripts/handoff.mjs" >/dev/null 2>&1 || true
