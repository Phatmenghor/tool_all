#!/usr/bin/env bash
# Every screen, the input probe and one review picture for a list of tools, so reviewers only have to look.
# usage: bash scripts/report/capture-batch.sh <slug>...   (two screen variants at a time)
cd "$(dirname "$0")/../.." || exit 1
export TOOLS_PLAYWRIGHT_CORE="${TOOLS_PLAYWRIGHT_CORE:-$(cygpath -w "$HOME/.shadowtools/node/node_modules/playwright-core" 2>/dev/null)}"
export TOOLS_CHROME="${TOOLS_CHROME:-C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe}"
export VERIFY_BUILD="$(docker inspect --format '{{.Image}}' tool_all-frontend-1 | cut -c8-19)"
args=(); for s in "$@"; do args+=(--tool "$s"); done
for pair in "desktop-en-light desktop-kh-dark" "tablet-en-light tablet-kh-dark" "phone-en-dark phone-kh-light"; do
  for v in $pair; do
    node learning-mode/frontend/scripts/verify-all-ui.mjs --variant "$v" --concurrency 1 --shots --layout "${args[@]}" > "backups/db/batch-$v.log" 2>&1 &
  done
  wait
  for v in $pair; do echo "$v $(tail -1 "backups/db/batch-$v.log")"; done
done
node scripts/report/probe-acceptance.mjs "$@"
PY="${REPORT_PYTHON:-python}"
for s in "$@"; do "$PY" scripts/report/review-sheet.py "$s" >/dev/null || echo "no sheet for $s"; done
