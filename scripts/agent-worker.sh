#!/usr/bin/env bash
# Keeps one external AI working through the queue: take a task, run it headless, record the outcome, take the next.
#   bash scripts/agent-worker.sh codex|antigravity|claude     (ONESHOT=1: one task, then exit; used by the supervisor)
# Exit: 0 task finished, 3 queue empty, 10 the AI stopped before finishing.
# Stops when the queue is empty, when the CLI fails (limit, crash, sign-out: the task goes back to the queue), or when
# docs/parallel/STOP exists. Workers never commit; the coordinator reviews and integrates.
set -uo pipefail
cd "$(git -C "$(dirname "$0")" rev-parse --show-toplevel)"
ai=${1:?codex, antigravity or claude}
while [ ! -e docs/parallel/STOP ]; do
  bash scripts/task.sh reap >/dev/null
  # any eligible pending task of any prefix (task.sh: owner marks, dependencies; V visual tasks stay deferred)
  id=$(bash scripts/task.sh next "$ai") || { echo "queue empty"; exit 3; }
  case "$id" in
    TM*|C[0-9]*) brief=docs/parallel/BRIEF_TESTING.md ;;
    T[0-9]*) brief=docs/parallel/BRIEF_KHMER.md ;;
    [FV][0-9]*) brief=docs/parallel/BRIEF_VERIFY.md ;;
    W[0-9]*) brief=docs/parallel/BRIEF_UI_PASS.md ;;
    *) brief=.ai/MEMORY.md ;;
  esac
  report=docs/parallel/reports/$id.md
  previous=$([ -f "$report" ] && echo "A previous worker left $report and partly changed files: continue from there.")
  prompt="Read $brief and do task $id: $(awk -F'\t' -v id="$id" '$1==id{print $5}' .ai/work/tasks/QUEUE.tsv). It is already claimed for you as $ai: do not claim another task. NO screenshots and NO browser (user, 2026-12-29). Do not commit or push. Other workers edit other files now: stay inside the files of your task and re-read a file right before editing it. Finish by writing $report whose last line is 'RESULT: done' or 'RESULT: blocked <reason>'. $previous"
  [ "$ai" = antigravity ] && prompt="$prompt Do NOT run any terminal command (none can be approved here): use only your file read, search and edit tools, and write tests not run in the report."
  echo "$(date '+%F %T') $ai starts $id"
  case "$ai" in
    codex|codex[0-9]) codex exec -s workspace-write -C "$PWD" "$prompt" < /dev/null & ;;
    antigravity) agy --mode accept-edits --print-timeout 30m -p "$prompt" < /dev/null & ;;
    claude) # edits are allowed; the only shell command allowed is a locked, targeted test run
      claude -p "$prompt Run tests only as: bash ../../scripts/with-lock.sh test -- npx vitest run <paths> (from learning-mode/frontend)." \
        --permission-mode acceptEdits --allowedTools "Read,Edit,Write,Glob,Grep,Bash(bash ../../scripts/with-lock.sh test -- npx vitest run *)" < /dev/null & ;;
    *) echo "unknown ai: $ai"; exit 2 ;;
  esac
  child=$!
  while kill -0 "$child" 2>/dev/null; do bash scripts/task.sh heartbeat "$id" $$; sleep 30; done
  wait "$child"; code=$?
  if [ $code -eq 0 ] && grep -q '^RESULT: done' "$report" 2>/dev/null; then
    bash scripts/task.sh done "$id" "implemented by $ai; see $report; browser verification pending"
  elif [ $code -eq 0 ] && grep -q '^RESULT: blocked' "$report" 2>/dev/null; then
    bash scripts/task.sh block "$id" "see $report"
  else
    bash scripts/task.sh release "$id" "$ai stopped (exit $code) before finishing; released for another agent"
    echo "$(date '+%F %T') $ai stopped on $id (exit $code)"; exit 10
  fi
  [ -n "${ONESHOT:-}" ] && exit 0
done
