#!/usr/bin/env bash
set -euo pipefail
ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"

echo "Generating SQL seed files from catalog/*.json..."
python3 "$ROOT/scripts/generate_seed_sql.py"

for file in \
  "$ROOT/database/seeds/001_seed_categories.sql" \
  "$ROOT/database/seeds/002_seed_tools.sql" \
  "$ROOT/database/seeds/003_seed_plans_settings.sql" \
  "$ROOT/database/seeds/004_seed_faqs.sql"; do
  if [ -f "$file" ]; then
    echo "Applying $(basename "$file")..."
    docker compose -f "$ROOT/docker-compose.yml" exec -T postgres \
      psql -U shadowtools -d shadowtools -v ON_ERROR_STOP=1 < "$file"
  fi
done

echo "Database seed complete."
