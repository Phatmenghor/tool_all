-- The product is now called "Learning Mode" (formerly ShadowTools). Rename the visible text that earlier migrations seeded.
-- Only user-visible text columns are touched: sample data, code and technical tokens keep their values. Portable SQL (H2 + PostgreSQL).
UPDATE tool_categories SET
    description = REPLACE(description, 'ShadowTools', 'Learning Mode'),
    seo_title = REPLACE(seo_title, 'ShadowTools', 'Learning Mode'),
    seo_description = REPLACE(seo_description, 'ShadowTools', 'Learning Mode'),
    intro_content = REPLACE(intro_content, 'ShadowTools', 'Learning Mode')
WHERE description LIKE '%ShadowTools%' OR seo_title LIKE '%ShadowTools%' OR seo_description LIKE '%ShadowTools%' OR intro_content LIKE '%ShadowTools%';

UPDATE category_translations SET
    description = REPLACE(description, 'ShadowTools', 'Learning Mode'),
    seo_title = REPLACE(seo_title, 'ShadowTools', 'Learning Mode'),
    seo_description = REPLACE(seo_description, 'ShadowTools', 'Learning Mode'),
    intro_content = REPLACE(intro_content, 'ShadowTools', 'Learning Mode')
WHERE description LIKE '%ShadowTools%' OR seo_title LIKE '%ShadowTools%' OR seo_description LIKE '%ShadowTools%' OR intro_content LIKE '%ShadowTools%';

UPDATE tool_translations SET
    short_description = REPLACE(short_description, 'ShadowTools', 'Learning Mode'),
    description = REPLACE(description, 'ShadowTools', 'Learning Mode'),
    seo_title = REPLACE(seo_title, 'ShadowTools', 'Learning Mode'),
    seo_description = REPLACE(seo_description, 'ShadowTools', 'Learning Mode'),
    limitations = REPLACE(limitations, 'ShadowTools', 'Learning Mode')
WHERE short_description LIKE '%ShadowTools%' OR description LIKE '%ShadowTools%' OR seo_title LIKE '%ShadowTools%'
   OR seo_description LIKE '%ShadowTools%' OR limitations LIKE '%ShadowTools%';

UPDATE tool_content_sections SET
    title_en = REPLACE(title_en, 'ShadowTools', 'Learning Mode'),
    title_kh = REPLACE(title_kh, 'ShadowTools', 'Learning Mode'),
    body_html_en = REPLACE(body_html_en, 'ShadowTools', 'Learning Mode'),
    body_html_kh = REPLACE(body_html_kh, 'ShadowTools', 'Learning Mode')
WHERE title_en LIKE '%ShadowTools%' OR title_kh LIKE '%ShadowTools%'
   OR body_html_en LIKE '%ShadowTools%' OR body_html_kh LIKE '%ShadowTools%';

UPDATE tool_definitions SET
    short_description = REPLACE(short_description, 'ShadowTools', 'Learning Mode'),
    limitations = REPLACE(limitations, 'ShadowTools', 'Learning Mode'),
    seo_title = REPLACE(seo_title, 'ShadowTools', 'Learning Mode'),
    seo_description = REPLACE(seo_description, 'ShadowTools', 'Learning Mode'),
    keywords = REPLACE(keywords, 'ShadowTools', 'Learning Mode')
WHERE short_description LIKE '%ShadowTools%' OR limitations LIKE '%ShadowTools%' OR seo_title LIKE '%ShadowTools%'
   OR seo_description LIKE '%ShadowTools%' OR keywords LIKE '%ShadowTools%';
