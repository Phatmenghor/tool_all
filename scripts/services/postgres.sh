#!/usr/bin/env bash
# PostgreSQL:  scripts/services/postgres.sh [start|stop|restart|logs|status]
source "$(dirname "$0")/_common.sh"
action=${1:-start}
run_service postgres "$action"
# Every project database must exist once postgres is up (safe to repeat)
case "$action" in start|restart) bash scripts/db/create-databases.sh ;; esac
