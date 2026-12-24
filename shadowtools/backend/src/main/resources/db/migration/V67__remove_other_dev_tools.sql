-- V67: remove the Other Dev Tools subcategory; its three tools move to the subcategories where they belong.

-- Tool ids, slugs, favorites and usage logs are untouched. The old path redirects to Developer Tools.

-- uuid-generator goes to UUID & ID Generators (V65); if that subcategory is missing it falls back to Encoding.

UPDATE tool_definitions
SET subcategory_id = (SELECT id FROM tool_categories WHERE slug = 'date-time-tools'), category_id = (SELECT parent_id FROM tool_categories WHERE slug = 'date-time-tools'), group_id = NULL
WHERE slug = 'cron-expression-parser' AND EXISTS (SELECT 1 FROM tool_categories WHERE slug = 'date-time-tools');

UPDATE tool_definitions
SET subcategory_id = (SELECT id FROM tool_categories WHERE slug = 'text-tools'), category_id = (SELECT parent_id FROM tool_categories WHERE slug = 'text-tools'), group_id = NULL
WHERE slug = 'regex-tester' AND EXISTS (SELECT 1 FROM tool_categories WHERE slug = 'text-tools');

UPDATE tool_definitions
SET subcategory_id = (SELECT id FROM tool_categories WHERE slug = COALESCE((SELECT 'uuid-id-generators' FROM tool_categories WHERE slug = 'uuid-id-generators'), 'encoding')), category_id = (SELECT id FROM tool_categories WHERE slug = 'developer-tools'), group_id = NULL
WHERE slug = 'uuid-generator';

DELETE FROM tool_category_links
WHERE category_id IN (SELECT id FROM tool_categories WHERE slug = 'other-dev-tools');

-- A moved tool must not also be linked into the subcategory it now lives in.
DELETE FROM tool_category_links
WHERE EXISTS (SELECT 1 FROM tool_definitions t WHERE t.id = tool_category_links.tool_id AND t.slug IN ('cron-expression-parser', 'regex-tester', 'uuid-generator') AND t.subcategory_id = tool_category_links.category_id);

UPDATE tool_categories
SET is_deleted = TRUE, deleted_at = CURRENT_TIMESTAMP
WHERE slug = 'other-dev-tools'
  AND NOT EXISTS (SELECT 1 FROM tool_definitions t WHERE t.subcategory_id = tool_categories.id AND t.is_deleted = FALSE);

INSERT INTO category_slug_redirects (id, version, created_at, old_slug, new_path)
SELECT 'fabc1e90-9b9c-8548-8c33-07855122a847', 0, CURRENT_TIMESTAMP, 'other-dev-tools', 'developer-tools'
WHERE NOT EXISTS (SELECT 1 FROM category_slug_redirects WHERE old_slug = 'other-dev-tools');
