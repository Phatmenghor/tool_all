#!/usr/bin/env bash
# Shows what the shadowtools database holds for the category and compares it with migration V51.
# Usage: bash scripts/db/check-category.sh [database]   (default: shadowtools)
set -euo pipefail
DB="${1:-shadowtools}"
CONTAINER="${POSTGRES_CONTAINER:-shadow-services-postgres-1}"
MIGRATION="$(dirname "$0")/../../learning-mode/backend/src/main/resources/db/migration/V51__category_data.sql"
psql_run() { docker exec "$CONTAINER" psql -U postgres -d "$DB" "$@"; }

echo "== Flyway: latest migration applied"
psql_run -tAc "select version || ' ' || description from flyway_schema_history order by installed_rank desc limit 1"

echo
echo "== Rows in the database (live) vs rows in V51"
printf '%-24s %8s %8s\n' table database v51
for t in tool_categories category_translations tool_definitions tool_translations tool_content_sections tool_faqs; do
  live=$(psql_run -tAc "select count(*) from $t where is_deleted = false")
  seed=$(grep -c "^INSERT INTO $t " "$MIGRATION" || true)
  printf '%-24s %8s %8s\n' "$t" "$live" "$seed"
done

echo
echo "== Tools per category"
psql_run -c "select c.code, c.name, count(t.id) as tools from tool_categories c left join tool_definitions t on t.category_id = c.id and t.is_deleted = false where c.is_deleted = false group by c.code, c.name, c.sort_order order by c.sort_order"

echo "== Tools by strategy"
psql_run -c "select strategy, count(*) from tool_definitions where is_deleted = false group by strategy order by 2 desc"
