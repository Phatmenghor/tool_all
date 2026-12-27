#!/usr/bin/env bash
# Browser sweep of every public tool, in chunks so heavy.lock is free between chunks for builds and tests.
#   bash scripts/report/sweep.sh [variant...]    (default: all four). Resumable: finished tools are skipped.
cd "$(git -C "$(dirname "$0")" rev-parse --show-toplevel)" || exit 1
LOCK=/private/tmp/claude-501/heavy.lock
export TOOLS_PLAYWRIGHT_CORE="${TOOLS_PLAYWRIGHT_CORE:-/Users/shadow/Freelance/movie/tests/node_modules/playwright-core}"
total=$(grep -c '"public" : true' docs/report/inventory.jsonl)
[ $# -gt 0 ] || set -- phone-kh-light desktop-en-light desktop-kh-dark phone-en-dark tablet-en-light tablet-kh-dark
for v in "$@"; do
  out=docs/report/results/ui-$v.jsonl
  while :; do
    before=$(grep -o '^{"slug":"[^"]*"' "$out" 2>/dev/null | sort -u | wc -l)
    [ "$before" -ge "$total" ] && break
    while ! mkdir "$LOCK" 2>/dev/null; do sleep 15; done
    # A hung server would record every tool as failed; stop instead.
    curl -sf -m 30 -o /dev/null http://localhost:3000/ || { rmdir "$LOCK"; echo "site not responding, stopping"; exit 1; }
    node shadowtools/frontend/scripts/verify-all-ui.mjs --variant "$v" --limit 200 --shots --layout
    rmdir "$LOCK"
    after=$(grep -o '^{"slug":"[^"]*"' "$out" 2>/dev/null | sort -u | wc -l)
    echo "$v: $after/$total"
    [ "$after" -gt "$before" ] || { echo "no progress, stopping"; exit 1; }
    sleep 20
  done
done
