#!/usr/bin/env bash
# Shared task queue for Claude Code, Codex CLI and Antigravity (.ai/work/tasks/QUEUE.tsv).
#   task.sh list                      show the queue
#   task.sh claim <ai> [id]           take the given task, or the first pending one (atomic)
#   task.sh done|fail|block|release <id> "<note>"
#   task.sh next <ai> [prefix]        atomically take the first eligible pending task (W, F, T first)
#   task.sh eligible <ai>             every pending task: "<id> ok" or "<id> <why it waits>"
#   task.sh heartbeat <id> [pid]      renew the lease of an active task. Workers pass their pid; in-app agents pass
#                                     none and must repeat it at least every CLAUDE_LEASE_MINUTES (default 180)
#   task.sh reap [minutes]            re-queue active tasks whose process is gone (lease older than [minutes], default 5)
#                                     or whose pid-less lease expired; never while a live process holds the task
# Owner column of a pending task: - or any (everyone), codex (Codex only), claude (Claude only), owner (nobody).
set -euo pipefail
cd "$(git -C "$(dirname "$0")" rev-parse --show-toplevel)"
source scripts/alive.sh
F=.ai/work/tasks/QUEUE.tsv
# The queue is local (git-ignored): start an empty one on a fresh clone.
[ -f "$F" ] || { mkdir -p "$(dirname "$F")"; printf 'id\tstatus\towner\tupdated\ttitle\tnote\n' >"$F"; }
LOCK=${TASKS_LOCK:-/private/tmp/shadowtools-tasks.lock}
mkdir -p "$(dirname "$LOCK")"
cmd=${1:-list}
if [ "$cmd" = list ]; then column -t -s $'\t' "$F"; exit 0; fi
eligible() { # ai
  awk -F'\t' -v ai="$1" '
    NR>1 && $1!="" { n++; id[n]=$1; st[$1]=$2; ow[$1]=$3; title[$1]=$5; text[$1]=$5" "$6 }
    END {
      for (i=1; i<=n; i++) { k=id[i]; if (st[k]=="active") open++; if (st[k]!="pending") continue
        o=ow[k]; any=(o=="-" || o=="" || o=="any")
        if (k ~ /^V/ || o=="owner") why[k]="deferred to the owner"
        else if (ai=="claude" && !any && o!="claude") why[k]="marked for " o
        else if (ai!="claude" && !any && o !~ /^(codex[0-9]*|antigravity)$/) why[k]="marked for " o
        s=text[k]
        while (why[k]=="" && match(s, /after [A-Z]+[0-9]+[a-z]?/)) {
          d=substr(s, RSTART+6, RLENGTH-6); s=substr(s, RSTART+RLENGTH)
          if ((d in st) && st[d]!="done") why[k]="waits for " d " (" st[d] ")"
        }
        if (title[k] !~ /^Final/ && why[k] !~ /^(waits|deferred)/) open++
      }
      for (pass=1; pass<=2; pass++) for (i=1; i<=n; i++) { k=id[i]
        if (st[k]!="pending" || (k ~ /^[WFT][0-9]/) != (pass==1)) continue
        if (why[k]=="" && title[k] ~ /^Final/ && open>0) why[k]="final task: waits for " open " open task(s)"
        print k "\t" (why[k]=="" ? "ok" : why[k])
      }
    }' "$F"
}
if [ "$cmd" = eligible ]; then eligible "${2:?ai name}"; exit 0; fi
for _ in $(seq 60); do mkdir "$LOCK" 2>/dev/null && break; sleep 1; done
[ -d "$LOCK" ] || { echo "task lock busy: $LOCK"; exit 1; }
trap 'rmdir "$LOCK"' EXIT
now=$(date '+%Y-%m-%d %H:%M')
set_row() { # id status owner note
  awk -F'\t' -v OFS='\t' -v id="$1" -v s="$2" -v o="$3" -v n="$4" -v t="$now" \
    '$1==id { $2=s; if (o!="") $3=o; $4=t; if (n!="") $6=n } { print }' "$F" > "$F.tmp" && mv "$F.tmp" "$F"
}
HB=docs/parallel/heartbeats
# lease file: "<pid or -> <epoch> <owner mark before the claim>"
owner_of() { awk -F'\t' -v id="$1" '$1==id{print $3}' "$F"; }
status_of() { awk -F'\t' -v id="$1" '$1==id{print $2}' "$F"; }
lease() { pid=""; at=""; mark=""; if [ -f "$HB/$1" ]; then read -r pid at mark < "$HB/$1" || true; fi; }
write_lease() { mkdir -p "$HB"; echo "$2 $(date +%s) $3" > "$HB/$1"; }
drop_lease() { local name=${1:?task id}; unlink "docs/parallel/heartbeats/$name" 2>/dev/null || true; }
requeue_owner() { # id -> owner column to restore when the task goes back to the queue
  lease "$1"
  if [ -n "$mark" ]; then echo "$mark"; else case "$(owner_of "$1")" in codex*|antigravity) echo - ;; esac; fi
}
take() { # id ai
  mark=$(owner_of "$1"); set_row "$1" active "$2" ""; write_lease "$1" - "${mark:--}"
}
case "$cmd" in
  next)
    ai=${2:?ai name}; prefix=${3:-}
    id=$(eligible "$ai" | awk -F'\t' -v p="$prefix" '$2=="ok" && !f && index($1,p)==1 {print $1; f=1}')
    [ -n "$id" ] || exit 3
    take "$id" "$ai"
    echo "$id" ;;
  heartbeat)
    id=${2:?task id}
    [ "$(status_of "$id")" = active ] || { echo "$id is not active: your lease is gone, claim it again"; exit 1; }
    lease "$id"; write_lease "$id" "${3:--}" "$mark" ;;
  reap)
    now_s=$(date +%s)
    for f in "$HB"/*; do
      [ -e "$f" ] || continue
      [ "$(status_of "${f##*/}")" = active ] || drop_lease "${f##*/}"
    done
    for id in $(awk -F'\t' '$2=="active" && $3!="owner"{print $1}' "$F"); do
      pgrep -f "do task $id: " >/dev/null 2>&1 && continue # a running AI process holds it
      lease "$id"
      if [ -z "$at" ]; then write_lease "$id" - ""; continue; fi # no lease yet: the clock starts now
      if [ "$pid" = - ]; then
        [ $(( now_s - at )) -ge $(( ${CLAUDE_LEASE_MINUTES:-180} * 60 )) ] || continue
        why="lease expired (no heartbeat from $(owner_of "$id"))"
      else
        alive "$pid" && continue
        [ $(( now_s - at )) -ge $(( ${2:-5} * 60 )) ] || continue
        why="lease expired (worker $pid gone)"
      fi
      o=$(requeue_owner "$id")
      set_row "$id" pending "$o" "$why; files may be partly changed: read the report first"
      drop_lease "$id"; echo "released $id"
    done ;;
  claim)
    ai=${2:?ai name}; id=${3:-}
    [ -n "$id" ] || id=$(eligible "$ai" | awk -F'\t' '$2=="ok" && !f {print $1; f=1}')
    [ -n "$id" ] || { echo "no pending task"; exit 1; }
    st=$(status_of "$id")
    [ "$st" = pending ] || { echo "$id is $st, not pending (release it first if its owner is gone)"; exit 1; }
    take "$id" "$ai"
    grep "^$id	" "$F"
    echo "keep the lease: bash scripts/task.sh heartbeat $id (at least every ${CLAUDE_LEASE_MINUTES:-180} minutes)" >&2 ;;
  done|fail|block|release)
    id=${2:?task id}; s=$cmd; o=""
    [ "$cmd" = release ] && { s=pending; o=$(requeue_owner "$id"); }
    [ "$cmd" = fail ] && s=failed
    [ "$cmd" = block ] && s=blocked
    set_row "$id" "$s" "$o" "${3:-}"; drop_lease "$id"; grep "^$id	" "$F" ;;
  *) echo "unknown command: $cmd"; exit 1 ;;
esac
