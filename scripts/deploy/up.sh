#!/usr/bin/env bash
# Start things one by one:  scripts/deploy/up.sh services | tools | free-api | movie | all | down
set -euo pipefail
cd "$(dirname "$0")/../.."
svc() { docker compose -f services/docker-compose.yml --env-file .env "$@"; }
app() { docker compose --env-file .env "$@"; }
services() { svc up -d --build --wait; bash scripts/db/create-databases.sh; }
case "${1:-}" in
  services) services ;;
  tools) services; app up -d --build --wait worker backend frontend ;;
  free-api) services; app --profile free-api up -d --build --wait free-api ;;
  movie) services; app --profile movie up -d --build --wait movie-backend ;;
  all) services; app --profile free-api --profile movie up -d --build ;;
  down) app --profile free-api --profile movie down; svc down ;;
  *) echo "usage: $0 services|tools|free-api|movie|all|down" >&2; exit 1 ;;
esac
svc ps; app --profile free-api --profile movie ps
