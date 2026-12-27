#!/usr/bin/env bash
# Exports the real tool inventory from Postgres to docs/report/inventory.jsonl (one tool per line).
set -euo pipefail
cd "$(git -C "$(dirname "$0")" rev-parse --show-toplevel)"
mkdir -p docs/report
docker compose -f services/postgres.yml --env-file .env exec -T postgres psql -U postgres -d shadowtools -At -v ON_ERROR_STOP=1 >docs/report/inventory.jsonl <<'SQL'
select json_build_object(
  'id', t.id, 'code', t.code, 'slug', t.slug, 'name', t.name,
  'category', c.name, 'subcategory', s.name, 'group', g.name,
  'status', t.status, 'strategy', t.strategy,
  'public', (t.enabled and t.published and not t.archived and not t.is_deleted),
  'khmer', exists(select 1 from tool_translations tr where tr.tool_id = t.id and lower(tr.locale) in ('kh','km')),
  'english', exists(select 1 from tool_translations tr where tr.tool_id = t.id and lower(tr.locale) = 'en')
)
from tool_definitions t
join tool_categories c on c.id = t.category_id
join tool_categories s on s.id = t.subcategory_id
left join tool_categories g on g.id = t.group_id
where not t.is_deleted
order by c.name, s.name, t.sort_order, t.slug;
SQL
wc -l docs/report/inventory.jsonl
