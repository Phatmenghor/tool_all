-- All 115 Nginx tool engines now ship in the frontend client manifest, so the tools become visible to visitors.
UPDATE tool_definitions
SET status = 'READY'
WHERE code LIKE 'ngx\_%' ESCAPE '\'
  AND status = 'ENGINE_UNAVAILABLE';
