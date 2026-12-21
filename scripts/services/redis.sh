#!/usr/bin/env bash
# Redis:  scripts/services/redis.sh [start|stop|restart|logs|status]
source "$(dirname "$0")/_common.sh"
run_service redis "${1:-start}"
