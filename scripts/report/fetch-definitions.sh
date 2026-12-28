#!/usr/bin/env bash
# Every tool's definition (fields, required flags, samples, Khmer labels), read straight from the local database:
# asking the API 6,000 times runs into its rate limit. Read-only.
cd "$(dirname "$0")/../.." || exit 1
mkdir -p backups/sweep
PG="${PG_CONTAINER:-shadow-services-postgres-1}"
docker exec -i "$PG" sh -c 'PGCLIENTENCODING=UTF8 psql -U "$POSTGRES_USER" -d shadowtools -At' > backups/sweep/definitions.jsonl <<'SQL'
select json_build_object(
  'slug', t.slug, 'engineCode', coalesce(t.engine_code, b.engine_code, t.slug), 'strategy', t.strategy,
  'preset', nullif(t.preset_options_json::text, '')::json,
  'definition', coalesce(nullif(t.definition_json::text, ''), b.definition_json::text, '{}')::json)
from tool_definitions t left join tool_definitions b on b.id = t.preset_of_id
where not t.is_deleted;
SQL
wc -l < backups/sweep/definitions.jsonl
