#!/usr/bin/env bash
# Start the stacks one by one:  scripts/deploy/up.sh infra | tools | free-api | movie | all | down
set -euo pipefail
cd "$(dirname "$0")/../.."
dc() { docker compose "$@"; }
infra() { dc up -d --wait postgres redis; bash scripts/db/create-databases.sh; }
case "${1:-}" in
  infra) infra ;;
  tools) infra; dc up -d --build --wait worker backend frontend ;;
  free-api) infra; dc --profile free-api up -d --build --wait free-api ;;
  movie) infra; dc --profile movie up -d --build --wait movie-backend movie-media ;;
  all) infra; dc --profile free-api --profile movie up -d --build ;;
  down) dc --profile free-api --profile movie down ;;
  *) echo "usage: $0 infra|tools|free-api|movie|all|down" >&2; exit 1 ;;
esac
dc --profile free-api --profile movie ps
