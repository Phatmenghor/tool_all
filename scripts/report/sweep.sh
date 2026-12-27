#!/usr/bin/env bash
# Browser sweep of every public tool, in chunks so heavy.lock is free between chunks for builds and tests.
#   bash scripts/report/sweep.sh [variant...]    (default: all four). Resumable: finished tools are skipped.
cd "$(git -C "$(dirname "$0")" rev-parse --show-toplevel)" || exit 1
export TOOLS_PLAYWRIGHT_CORE="${TOOLS_PLAYWRIGHT_CORE:-/Users/shadow/Freelance/movie/tests/node_modules/playwright-core}"
total=$(grep -c '"public" : true' docs/report/inventory.jsonl)
[ $# -gt 0 ] || set -- phone-kh-light desktop-en-light desktop-kh-dark phone-en-dark tablet-en-light tablet-kh-dark
CONTROL=docs/report/control
mkdir -p "$CONTROL"
paused() { [ -e "$CONTROL/sweep.pause" ]; }
report() { bash scripts/with-lock.sh report -- bash scripts/report/build.sh >/dev/null || echo "report build failed"; }
# Tools queued from the admin dashboard are retested first, in every variant; old rows stay as history.
retest() {
  [ -s "$CONTROL/queue.txt" ] || return 0
  local args=() slug
  while read -r slug; do [ -n "$slug" ] && args+=(--tool "$slug"); done < <(head -50 "$CONTROL/queue.txt")
  for r in phone-kh-light desktop-en-light desktop-kh-dark phone-en-dark tablet-en-light tablet-kh-dark; do
    bash scripts/with-lock.sh retest -- node shadowtools/frontend/scripts/verify-all-ui.mjs --variant "$r" --shots --layout "${args[@]}"
  done
  sed -i '' '1,50d' "$CONTROL/queue.txt"
  report
}
for v in "$@"; do
  out=docs/report/results/ui-$v.jsonl
  while :; do
    before=$(grep -o '^{"slug":"[^"]*"' "$out" 2>/dev/null | sort -u | wc -l)
    [ "$before" -ge "$total" ] && break
    # Pause from the dashboard or by hand; the sweep waits here and carries on when the file is removed.
    while paused; do sleep 30; done
    retest
    # A hung server would record every tool as failed; stop instead.
    curl -sf -m 30 -o /dev/null http://localhost:3000/ || { echo "site not responding, stopping"; exit 1; }
    bash scripts/with-lock.sh sweep -- node shadowtools/frontend/scripts/verify-all-ui.mjs --variant "$v" --limit 200 --shots --layout
    after=$(grep -o '^{"slug":"[^"]*"' "$out" 2>/dev/null | sort -u | wc -l)
    echo "$v: $after/$total"
    report
    [ "$after" -gt "$before" ] || { echo "no progress, stopping"; exit 1; }
    sleep 20
  done
done
