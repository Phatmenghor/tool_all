#!/usr/bin/env bash
# Resource Storage:  scripts/services/resource-storage.sh [start|stop|restart|logs|status]
# It needs PostgreSQL: start that first (or use all.sh).
source "$(dirname "$0")/_common.sh"
run_service resource-storage "${1:-start}"
