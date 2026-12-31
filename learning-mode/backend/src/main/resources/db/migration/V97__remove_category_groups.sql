-- V97: remove the group level (level 2). The tree is category (0) -> subcategory (1); every tool keeps its
-- primary subcategory (tool_definitions.subcategory_id) and its top-level category (category_id).
-- Portable SQL: runs on PostgreSQL and on the H2 (PostgreSQL mode) database used by the tests.

-- 1. defensive: a tool placed on a group row moves to that group's subcategory (or category)
UPDATE tool_definitions
SET subcategory_id = (SELECT g.parent_id FROM tool_categories g WHERE g.id = tool_definitions.subcategory_id)
WHERE subcategory_id IN (SELECT id FROM tool_categories WHERE level = 2);

UPDATE tool_definitions
SET category_id = (SELECT s.parent_id FROM tool_categories g JOIN tool_categories s ON s.id = g.parent_id
                   WHERE g.id = tool_definitions.category_id)
WHERE category_id IN (SELECT id FROM tool_categories WHERE level = 2);

-- 2. extra placements on a group: drop those the tool already has on the parent subcategory or on a sibling group,
--    re-point the rest to the parent subcategory
DELETE FROM tool_category_links
WHERE category_id IN (SELECT id FROM tool_categories WHERE level = 2)
  AND (EXISTS (SELECT 1 FROM tool_definitions t, tool_categories g
               WHERE t.id = tool_category_links.tool_id AND g.id = tool_category_links.category_id
                 AND t.subcategory_id = g.parent_id)
    OR EXISTS (SELECT 1 FROM tool_category_links o, tool_categories g, tool_categories og
               WHERE g.id = tool_category_links.category_id AND o.tool_id = tool_category_links.tool_id
                 AND (o.category_id = g.parent_id
                      OR (og.id = o.category_id AND og.level = 2 AND og.parent_id = g.parent_id
                          AND o.id <> tool_category_links.id AND o.id < tool_category_links.id))));

UPDATE tool_category_links
SET category_id = (SELECT g.parent_id FROM tool_categories g WHERE g.id = tool_category_links.category_id)
WHERE category_id IN (SELECT id FROM tool_categories WHERE level = 2);

-- 3. drop the group column on tools (FK and index first)
ALTER TABLE tool_definitions DROP CONSTRAINT IF EXISTS fk_tool_group;
DROP INDEX IF EXISTS idx_tool_group;
ALTER TABLE tool_definitions DROP COLUMN IF EXISTS group_id;

-- 4. delete the group rows and what is keyed by them
DELETE FROM category_translations WHERE category_id IN (SELECT id FROM tool_categories WHERE level = 2);
DELETE FROM tool_categories WHERE level = 2;

-- 5. the tree is two levels deep now
ALTER TABLE tool_categories DROP CONSTRAINT IF EXISTS ck_category_level;
ALTER TABLE tool_categories ADD CONSTRAINT ck_category_level CHECK (level BETWEEN 0 AND 1);
