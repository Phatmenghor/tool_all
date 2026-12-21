#!/usr/bin/env bash
# Dump the whole database (catalog, users, job history, settings) to data/backups/<timestamp>.sql. Keeps the newest 14.
set -euo pipefail
cd "$(dirname "$0")/../.."
mkdir -p data/backups
out="data/backups/shadowtools_$(date +%Y%m%d_%H%M%S).sql"
docker compose -f services/docker-compose.yml --env-file .env exec -T postgres pg_dump -U "${DB_USERNAME:-postgres}" --no-owner --no-privileges --clean --if-exists "${DB_NAME:-shadowtools}" > "$out"
echo "==> Saved $out ($(wc -c < "$out") bytes)"
ls -1t data/backups/shadowtools_*.sql | tail -n +15 | xargs -r rm -f
