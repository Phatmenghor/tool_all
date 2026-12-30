#!/usr/bin/env bash
# Start of every session (Claude Desktop, Claude Code CLI, Codex CLI, Antigravity): one screen that says where
# the project stands and what to do next. Reads state, changes nothing except one thing: a leftover
# heavy.lock is removed, but only after confirming no heavy job is running and the lock is over a minute old.
#   bash scripts/resume.sh
cd "$(git -C "$(dirname "$0")" rev-parse --show-toplevel)" || exit 1
B=$'\033[1m'; G=$'\033[32m'; Y=$'\033[33m'; R=$'\033[31m'; D=$'\033[2m'; X=$'\033[0m'
LOCK=/private/tmp/claude-501/heavy.lock
sec() { printf '%s\n' "${B}$1${X}"; }

sec "CURRENT STATE (.ai/MEMORY.md)"
sed -n '/^Updated:/,/^## /p' .ai/MEMORY.md | sed '$d' | sed '/^$/d'

sec "GIT"
b=$(git rev-parse --abbrev-ref HEAD); ab=$(git rev-list --left-right --count "origin/$b...$b" 2>/dev/null | tr '\t' ' ')
echo "  branch $b | behind/ahead of origin: ${ab:-unknown} | uncommitted files: $(git status --short | wc -l | tr -d ' ')"

sec "JOBS AND LOCKS"
JOBS=$(ps -axo pid,etime,command | grep -E "deploy/up\.sh|docker( compose)? .*build|buildx|vitest|tsc --noEmit|eslint|prettier|mvn |next build|verify-[a-z-]+-ui\.mjs|codex exec|agy " | grep -vE "grep|resume\.sh" | cut -c1-110)
if [ -n "$JOBS" ]; then echo "$JOBS" | sed 's/^/  running: /'; else echo "  no heavy job running"; fi
if [ -d "$LOCK" ]; then
  age=$(( $(date +%s) - $(stat -f %m "$LOCK") ))
  owner=$(awk 'NR==1{print $1}' "$LOCK.owner" 2>/dev/null)
  if [ -n "$owner" ] && kill -0 "$owner" 2>/dev/null; then echo "  heavy.lock held (${age}s) by $(cat "$LOCK.owner"): leave it"
  elif [ -n "$JOBS" ]; then echo "  heavy.lock held (${age}s) by the job above: leave it"
  elif [ "$age" -gt 60 ]; then rmdir "$LOCK" && echo "  ${Y}stale heavy.lock (${age}s old, no job running): removed${X}"
  else echo "  heavy.lock is ${age}s old: checking again in a moment is safer"; fi
else echo "  no heavy.lock"; fi

echo "  --- registered long jobs (scripts/job.sh):"; bash scripts/job.sh status 2>/dev/null | sed 's/^/  /'
sec "SERVICES AND IMAGES (reuse what is healthy)"
UP=$(docker ps --format '{{.Names}} {{.Status}}' 2>/dev/null)
if [ -z "$UP" ] && ! docker info >/dev/null 2>&1; then echo "  ${R}Docker is not running: open Docker Desktop${X}"; else
  for c in shadow-services-postgres-1 shadow-services-redis-1 shadow-services-resource-storage-1 tool_all-backend-1 tool_all-frontend-1; do
    st=$(echo "$UP" | grep "^$c " | cut -d' ' -f2-); [ -n "$st" ] && echo "  ${G}up${X}   $c ($st)" || echo "  ${Y}down${X} $c"; done
  newest=$(find learning-mode/frontend/src learning-mode/backend/src -type f -print0 2>/dev/null | xargs -0 stat -f %m 2>/dev/null | sort -n | tail -1)
  for img in tool_all-frontend tool_all-backend; do
    cr=$(docker image inspect -f '{{.Created}}' "$img" 2>/dev/null | cut -c1-19)
    if [ -z "$cr" ]; then echo "  image $img: ${Y}missing, build needed${X}"; continue; fi
    ic=$(date -j -u -f '%Y-%m-%dT%H:%M:%S' "$cr" +%s 2>/dev/null || echo 0)
    [ "$ic" -ge "${newest:-0}" ] && echo "  image $img: ${G}newer than the source, no rebuild needed${X}" || echo "  image $img: ${Y}older than the source: rebuild needed to deploy the newest code${X}"
  done
  have=$(docker compose -f services/postgres.yml --env-file .env exec -T postgres psql -U postgres -d shadowtools -At -c "select max(version::int) from flyway_schema_history where success" 2>/dev/null)
  want=$(ls learning-mode/backend/src/main/resources/db/migration | sed -n 's/^V\([0-9]*\)__.*/\1/p' | sort -n | tail -1)
  [ -n "$have" ] && { [ "$have" = "$want" ] && echo "  database migrations: ${G}V$have applied (latest)${X}" || echo "  database migrations: applied V$have, files go to V$want ${Y}(rebuild applies them)${X}"; } || echo "  database migrations: ${D}unknown (database not reachable)${X}"
fi

sec "CHECKS ALREADY PASSED (skip these while the code is unchanged)"
if [ -s .ai/work/logs/verified.tsv ]; then
  fp=$({ git rev-parse HEAD; git diff HEAD -- . ':!docs' ':!.ai' ':!*.md'; git ls-files -o --exclude-standard -- . ':!docs' ':!.ai' ':!*.md' | sort; } | shasum | cut -c1-12)
  while IFS=$'\t' read -r n f t r; do [ "$f" = "$fp" ] && echo "  ${G}valid${X}  $n: $r ${D}($t)${X}" || echo "  ${Y}stale${X}  $n: code changed since $t, run it again"; done < .ai/work/logs/verified.tsv
else echo "  none recorded"; fi

sec "AI ACCOUNTS"
bash scripts/ai-usage.sh 2>/dev/null | sed 's/\x1b\[[0-9;]*m//g' | grep -E "●|limit|Weekly|5-hour|weekly" | sed 's/^/ /' | head -12
echo
echo "${D}Next: do the \"Next pending\" line above. Save progress with scripts/checkpoint.sh after each task.${X}"
