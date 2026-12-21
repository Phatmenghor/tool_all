#!/usr/bin/env bash
# Idempotent: create the extra databases/roles on the shared postgres (shadowtools stays untouched).
set -euo pipefail
cd "$(dirname "$0")/../.."
[ -f .env ] && set -a && . ./.env && set +a
psql_() { docker compose exec -T postgres psql -v ON_ERROR_STOP=1 -U shadowtools -d postgres "$@"; }
make_db() { # name user password
  psql_ -tAc "SELECT 1 FROM pg_roles WHERE rolname='$2'" | grep -q 1 || psql_ -c "CREATE ROLE $2 LOGIN PASSWORD '$3'"
  psql_ -tAc "SELECT 1 FROM pg_database WHERE datname='$1'" | grep -q 1 || psql_ -c "CREATE DATABASE $1 OWNER $2"
  echo "==> database $1 ready"
}
make_db movie movie "${MOVIE_DB_PASSWORD:-movie-local-db-password}"
make_db shadowtools_free shadowtools_free "${FREE_DB_PASSWORD:-free-local-db-password}"
