#!/usr/bin/env bash
# Idempotent: create each project's database on the global postgres (all use the one DB_USERNAME user).
set -euo pipefail
cd "$(dirname "$0")/../.."
[ -f .env ] && set -a && . ./.env && set +a
SVC=(docker compose -f services/docker-compose.yml --env-file .env)
for db in shadowtools movie shadowtools_free; do
  "${SVC[@]}" exec -T postgres psql -U "${DB_USERNAME:-postgres}" -d postgres -tAc "SELECT 1 FROM pg_database WHERE datname='$db'" | grep -q 1 \
    || "${SVC[@]}" exec -T postgres psql -U "${DB_USERNAME:-postgres}" -d postgres -c "CREATE DATABASE $db"
  echo "==> database $db ready"
done
