#!/usr/bin/env bash
# Shared task queue for Claude Code, Codex CLI and Antigravity (docs/TASKS.tsv).
#   task.sh list                      show the queue
#   task.sh claim <ai> [id]           take the given task, or the first pending one (atomic)
#   task.sh done|fail|block|release <id> "<note>"
#   task.sh next <ai> <prefix>        atomically take the first pending task whose id starts with <prefix>
#   task.sh heartbeat <id> <pid>      renew the lease of an active task
#   task.sh reap [minutes]            release active tasks whose worker process is gone and lease is old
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
HB=docs/parallel/heartbeats
case "$cmd" in
  next)
    ai=${2:?ai name}; prefix=${3:?id prefix}
    id=$(awk -F'\t' -v p="$prefix" '$2=="pending" && index($1,p)==1{print $1; exit}' "$F")
    [ -n "$id" ] || exit 3
    set_row "$id" active "$ai" ""
    echo "$id" ;;
  heartbeat)
    mkdir -p "$HB"; echo "${3:?worker pid} $(date +%s)" > "$HB/${2:?task id}" ;;
  reap)
    for f in "$HB"/*; do
      [ -e "$f" ] || continue
      read -r pid at < "$f"; id=${f##*/}
      st=$(awk -F'\t' -v id="$id" '$1==id{print $2}' "$F")
      if [ "$st" != active ]; then rm -f "$f"; continue; fi
      if ! kill -0 "$pid" 2>/dev/null && [ $(( $(date +%s) - at )) -ge $(( ${2:-5} * 60 )) ]; then
        set_row "$id" pending "" "lease expired (worker $pid gone); files may be partly changed: read the report first"
        rm -f "$f"; echo "released $id"
      fi
    done ;;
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
