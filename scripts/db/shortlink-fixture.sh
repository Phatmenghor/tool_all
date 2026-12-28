#!/usr/bin/env bash
# Test fixture for the three manage tools of the short links, LOCAL development database only.
# Creates /s/ab3xy9 (the tool samples write it as aB3xY9; codes are stored in lower case) with the manage token
# "token-from-creation" of the samples. Safe to run again: it never touches a link with another token.
#   bash scripts/db/shortlink-fixture.sh          create or refresh
#   bash scripts/db/shortlink-fixture.sh remove   delete the fixture
set -euo pipefail
cd "$(git -C "$(dirname "$0")" rev-parse --show-toplevel)"
endpoint=${DOCKER_HOST:-$(docker context inspect -f '{{.Endpoints.docker.Host}}')}
case "$endpoint" in
  unix://* | npipe://*) ;;
  *) echo "refused: docker points to $endpoint, not this machine" >&2; exit 1 ;;
esac
hash=$(printf %s token-from-creation | shasum -a 256 | cut -d' ' -f1)
if [ "${1:-}" = remove ]; then
  sql="DELETE FROM short_link_clicks_daily WHERE code = 'ab3xy9' AND EXISTS (SELECT 1 FROM short_links WHERE code = 'ab3xy9' AND manage_token_hash = '$hash');
DELETE FROM short_links WHERE code = 'ab3xy9' AND manage_token_hash = '$hash';"
else
  sql="INSERT INTO short_links (id, created_at, updated_at, code, target_url, expires_at, click_count, manage_token_hash)
VALUES (gen_random_uuid(), LOCALTIMESTAMP, LOCALTIMESTAMP, 'ab3xy9', 'https://example.com/a/very/long/path?with=params',
        (now() AT TIME ZONE 'UTC') + INTERVAL '90 days', 5, '$hash')
ON CONFLICT (code) DO UPDATE SET expires_at = EXCLUDED.expires_at, click_count = 5, is_deleted = FALSE, deleted_at = NULL
  WHERE short_links.manage_token_hash = EXCLUDED.manage_token_hash;
INSERT INTO short_link_clicks_daily (code, click_date, click_count)
SELECT 'ab3xy9', (now() AT TIME ZONE 'UTC')::date - d, n FROM (VALUES (0, 2), (1, 3)) AS v(d, n)
WHERE EXISTS (SELECT 1 FROM short_links WHERE code = 'ab3xy9' AND manage_token_hash = '$hash')
ON CONFLICT (code, click_date) DO UPDATE SET click_count = EXCLUDED.click_count;"
fi
docker compose -f services/postgres.yml --env-file .env exec -T postgres \
  psql -U postgres -d shadowtools -v ON_ERROR_STOP=1 --single-transaction -c "$sql"
