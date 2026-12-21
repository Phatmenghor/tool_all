#!/usr/bin/env bash
# Restore a dump:  scripts/db/restore.sh data/backups/shadowtools_YYYYMMDD_HHMMSS.sql   (replaces current data, asks first)
set -euo pipefail
cd "$(dirname "$0")/../.."
f="${1:?usage: restore.sh <dump.sql>}"; [ -f "$f" ] || { echo "!! $f not found" >&2; exit 1; }
read -r -p "This REPLACES the current database with $f. Type yes: " a; [ "$a" = yes ] || exit 1
docker compose -f services/docker-compose.yml --env-file .env exec -T postgres psql -U "${DB_USERNAME:-postgres}" -d "${DB_NAME:-shadowtools}" < "$f"
echo "==> Restored"
