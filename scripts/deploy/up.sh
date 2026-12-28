#!/usr/bin/env bash
# Start things one by one:  scripts/deploy/up.sh services | tools | free-api | movie | all | down
set -euo pipefail
cd "$(dirname "$0")/../.."
app() { docker compose --env-file .env "$@"; }
services() { bash scripts/services/all.sh start; }
# Network that inspects HTTPS: trust the root saved by scripts/export-extra-ca.ps1 inside image builds (as setup.sh does).
[ -z "${EXTRA_CA_FILE:-}" ] && [ -s "$HOME/.tool_all_extra_ca.pem" ] && export EXTRA_CA_FILE="$HOME/.tool_all_extra_ca.pem"
case "${1:-}" in
  services) services ;;
  tools) services; app up -d --build --wait backend frontend ;;
  free-api) services; app --profile free-api up -d --build --wait free-api ;;
  movie) services; app --profile movie up -d --build --wait movie-backend ;;
  all) services; app --profile free-api --profile movie up -d --build ;;
  down) app --profile free-api --profile movie down; bash scripts/services/all.sh stop ;;
  *) echo "usage: $0 services|tools|free-api|movie|all|down" >&2; exit 1 ;;
esac
bash scripts/services/all.sh status; app --profile free-api --profile movie ps
