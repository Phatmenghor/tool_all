#!/usr/bin/env bash
# Shared task queue for Claude Code, Codex CLI and Antigravity (docs/TASKS.tsv).
#   task.sh list                      show the queue
#   task.sh claim <ai> [id]           take the given task, or the first pending one (atomic)
#   task.sh done|fail|block|release <id> "<note>"
set -euo pipefail
cd "$(git -C "$(dirname "$0")" rev-parse --show-toplevel)"
F=docs/TASKS.tsv
LOCK=/private/tmp/shadowtools-tasks.lock
mkdir -p "$(dirname "$LOCK")"
cmd=${1:-list}
if [ "$cmd" = list ]; then column -t -s $'\t' "$F"; exit 0; fi
for _ in $(seq 60); do mkdir "$LOCK" 2>/dev/null && break; sleep 1; done
[ -d "$LOCK" ] || { echo "task lock busy: $LOCK"; exit 1; }
trap 'rmdir "$LOCK"' EXIT
now=$(date '+%Y-%m-%d %H:%M')
set_row() { # id status owner note
  awk -F'\t' -v OFS='\t' -v id="$1" -v s="$2" -v o="$3" -v n="$4" -v t="$now" \
    '$1==id { $2=s; if (o!="") $3=o; $4=t; if (n!="") $6=n } { print }' "$F" > "$F.tmp" && mv "$F.tmp" "$F"
}
case "$cmd" in
  claim)
    ai=${2:?ai name}; id=${3:-}
    [ -n "$id" ] || id=$(awk -F'\t' '$2=="pending"{print $1; exit}' "$F")
    [ -n "$id" ] || { echo "no pending task"; exit 1; }
    st=$(awk -F'\t' -v id="$id" '$1==id{print $2}' "$F")
    [ "$st" = pending ] || { echo "$id is $st, not pending (release it first if its owner is gone)"; exit 1; }
    set_row "$id" active "$ai" ""
    grep "^$id	" "$F" ;;
  done|fail|block|release)
    id=${2:?task id}; s=$cmd
    [ "$cmd" = release ] && s=pending
    [ "$cmd" = fail ] && s=failed
    [ "$cmd" = block ] && s=blocked
    set_row "$id" "$s" "" "${3:-}"; grep "^$id	" "$F" ;;
  *) echo "unknown command: $cmd"; exit 1 ;;
esac
