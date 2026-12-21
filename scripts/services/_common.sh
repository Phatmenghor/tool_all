#!/usr/bin/env bash
# Shared helpers for the scripts in this folder. Sourced by them, not run directly.
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
cd "$ROOT"

command -v docker >/dev/null || { echo "!! Docker is not installed or not running" >&2; exit 1; }
[ -f .env ] || { echo "!! No .env: run scripts/deploy/service-start.sh once, or copy .env.example to .env" >&2; exit 1; }

if docker compose version >/dev/null 2>&1; then DC=(docker compose); else DC=(docker-compose); fi

# compose <service> <docker compose args...>   (one file per service: services/<service>.yml)
compose() {
  local service=$1
  shift
  "${DC[@]}" -f "services/${service}.yml" --env-file .env "$@"
}

# run_service <service> [start|stop|restart|logs|status]   (default: start)
run_service() {
  local service=$1 action=${2:-start}
  case "$action" in
    start)   echo "==> Starting $service"; compose "$service" up -d --build --wait ;;
    stop)    echo "==> Stopping $service"; compose "$service" stop ;;
    restart) run_service "$service" stop; run_service "$service" start ;;
    logs)    compose "$service" logs -f --tail=100 ;;
    status)  compose "$service" ps ;;
    *) echo "usage: $0 [start|stop|restart|logs|status]" >&2; return 1 ;;
  esac
}
