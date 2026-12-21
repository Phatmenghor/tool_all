#!/usr/bin/env bash
# Every shared service in the right order:  scripts/services/all.sh [start|stop|restart|status]
source "$(dirname "$0")/_common.sh"
action=${1:-start}
here="$(dirname "$0")"
case "$action" in
  start|restart) for s in postgres redis resource-storage; do bash "$here/$s.sh" "$action"; done ;;
  stop)          for s in resource-storage redis postgres; do bash "$here/$s.sh" stop; done ;;
  status)        for s in postgres redis resource-storage; do run_service "$s" status; done ;;
  *)             echo "usage: $0 [start|stop|restart|status]  (logs: use <service>.sh logs)" >&2; exit 1 ;;
esac
