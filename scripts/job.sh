#!/usr/bin/env bash
# Long jobs that keep running when a Claude session ends or the account is swapped.
#   bash scripts/job.sh start <name> "<purpose>" -- <command...>   run detached (waits for heavy.lock first)
#   bash scripts/job.sh status [name]                              one look, no polling: alive / finished / failed + last log line
#   bash scripts/job.sh register <name> <pid> <log> <exitfile> "<purpose>" "<command>"   record a job that is already running
# Every job is listed in .ai/work/logs/jobs.tsv with its pid, log and exit-code file. Logs live in /private/tmp/claude-501/jobs.
set -u
cd "$(git -C "$(dirname "$0")" rev-parse --show-toplevel)"
source scripts/alive.sh
mkdir -p .ai/work/logs
REG=.ai/work/logs/jobs.tsv; DIR=/private/tmp/claude-501/jobs; LOCK=/private/tmp/claude-501/heavy.lock
mkdir -p "$DIR"; touch "$REG"
now() { date '+%Y-%m-%d %H:%M'; }
drop() { grep -v "^$1	" "$REG" > "$REG.tmp"; mv "$REG.tmp" "$REG"; }
case "${1:-status}" in
  start) name="${2:?name}"; purpose="${3:?purpose}"; shift 3; [ "${1:-}" = "--" ] && shift
    log="$DIR/$name.log"; ex="$DIR/$name.exit"; rm -f "$ex"; cmd="$*"
    nohup bash -c "while ! mkdir '$LOCK' 2>/dev/null; do sleep 5; done; cd '$PWD'; $cmd; echo \$? > '$ex'; rmdir '$LOCK'" </dev/null >"$log" 2>&1 &
    pid=$!; drop "$name"; printf '%s\t%s\t%s\t%s\t%s\t%s\t%s\n' "$name" "$pid" "$(now)" "$log" "$ex" "$purpose" "$cmd" >> "$REG"
    echo "started $name (pid $pid); check with: bash scripts/job.sh status $name";;
  register) drop "$2"; printf '%s\t%s\t%s\t%s\t%s\t%s\t%s\n' "$2" "$3" "$(now)" "$4" "$5" "$6" "$7" >> "$REG"; echo "registered $2";;
  status) name="${2:-}"
    [ -s "$REG" ] || { echo "no jobs recorded"; exit 0; }
    while IFS=$'\t' read -r n pid at log ex purpose cmd; do
      [ -n "$name" ] && [ "$n" != "$name" ] && continue
      if [ -s "$ex" ]; then code=$(cat "$ex"); [ "$code" = 0 ] && st="FINISHED ok" || st="FAILED exit $code"
      elif alive "$pid"; then st="RUNNING"
      else st="STOPPED (no exit code; probably killed, rerun it)"; fi
      printf '%-22s %-26s pid %-6s since %s\n   %s\n   log: %s\n   last: %s\n' "$n" "$st" "$pid" "$at" "$purpose" "$log" "$(tail -n 1 "$log" 2>/dev/null | cut -c1-110)"
    done < "$REG";;
  *) sed -n 2,7p "$0";;
esac
