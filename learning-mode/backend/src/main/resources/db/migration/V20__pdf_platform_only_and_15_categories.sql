-- Phase 2 & Phase 7: Remove non-PDF catalog records and promote the 15 PDF categories to top-level (level = 0).
-- Safe on both existing PostgreSQL and empty H2 (MODE=PostgreSQL). Preserves users, jobs, plans, and PDF history.

-- 1. Remove non-PDF tool dependents and non-PDF tools
DELETE FROM favorite_tools
WHERE tool_id IN (
    SELECT td.id FROM tool_definitions td
    JOIN tool_categories c ON c.id = td.category_id
    WHERE c.code <> 'cat_pdf' AND c.code NOT LIKE 'grp_pdf_%'
);

DELETE FROM tool_translations
WHERE tool_id IN (
    SELECT td.id FROM tool_definitions td
    JOIN tool_categories c ON c.id = td.category_id
    WHERE c.code <> 'cat_pdf' AND c.code NOT LIKE 'grp_pdf_%'
);

DELETE FROM tool_content_sections
WHERE tool_id IN (
    SELECT td.id FROM tool_definitions td
    JOIN tool_categories c ON c.id = td.category_id
    WHERE c.code <> 'cat_pdf' AND c.code NOT LIKE 'grp_pdf_%'
);

DELETE FROM tool_faqs
WHERE tool_id IN (
    SELECT td.id FROM tool_definitions td
    JOIN tool_categories c ON c.id = td.category_id
    WHERE c.code <> 'cat_pdf' AND c.code NOT LIKE 'grp_pdf_%'
);

DELETE FROM tool_definitions
WHERE category_id IN (
    SELECT id FROM tool_categories
    WHERE code <> 'cat_pdf' AND code NOT LIKE 'grp_pdf_%'
);

-- 2. Remove non-PDF category translations and non-PDF categories
DELETE FROM category_translations
WHERE category_id IN (
    SELECT id FROM tool_categories
    WHERE code <> 'cat_pdf' AND code NOT LIKE 'grp_pdf_%'
);

DELETE FROM tool_categories
WHERE code <> 'cat_pdf' AND code NOT LIKE 'grp_pdf_%';

-- 3. Reassign PDF tools from grp_pdf_14 (batch-pdf-tools) and grp_pdf_16 (automation-api) to grp_pdf_15 (advanced-pdf-tools)
UPDATE tool_definitions
SET group_id = (SELECT id FROM tool_categories WHERE code = 'grp_pdf_15')
WHERE group_id IN (SELECT id FROM tool_categories WHERE code IN ('grp_pdf_14', 'grp_pdf_16'))
  AND EXISTS (SELECT 1 FROM tool_categories WHERE code = 'grp_pdf_15');

-- 4. Point every PDF tool's category_id to its group_id (when present) and clear group_id
UPDATE tool_definitions
SET category_id = group_id, group_id = NULL
WHERE group_id IS NOT NULL;

-- 5. Restore archived PDF tools that belong in the Phase 3 inventory
UPDATE tool_definitions
SET archived = FALSE, merged_into_id = NULL
WHERE slug IN ('compare-pdf-text', 'compare-pdf-pages-visually', 'pdfa-converter');

-- 6. Promote the active PDF groups to level = 0 top-level categories
UPDATE tool_categories
SET parent_id = NULL, level = 0, status = 'ACTIVE'
WHERE code LIKE 'grp_pdf_%' AND code NOT IN ('grp_pdf_14', 'grp_pdf_16');

UPDATE tool_categories
SET name = 'PDF AI Tools'
WHERE code = 'grp_pdf_08';

UPDATE tool_categories
SET sort_order = 14
WHERE code = 'grp_pdf_15';

-- 7. Remove obsolete wrapper/empty categories (cat_pdf, grp_pdf_14, grp_pdf_16)
DELETE FROM category_translations
WHERE category_id IN (SELECT id FROM tool_categories WHERE code IN ('cat_pdf', 'grp_pdf_14', 'grp_pdf_16'));

DELETE FROM tool_categories
WHERE code IN ('cat_pdf', 'grp_pdf_14', 'grp_pdf_16')
  AND id NOT IN (SELECT category_id FROM tool_definitions);
