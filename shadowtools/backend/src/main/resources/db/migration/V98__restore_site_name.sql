-- The product name is "ShadowTools" again. Reverses the visible text V95 changed. Portable SQL (H2 + PostgreSQL).
UPDATE tool_categories SET
    description = REPLACE(description, 'Learning Mode', 'ShadowTools'),
    seo_title = REPLACE(seo_title, 'Learning Mode', 'ShadowTools'),
    seo_description = REPLACE(seo_description, 'Learning Mode', 'ShadowTools'),
    intro_content = REPLACE(intro_content, 'Learning Mode', 'ShadowTools')
WHERE description LIKE '%Learning Mode%' OR seo_title LIKE '%Learning Mode%' OR seo_description LIKE '%Learning Mode%' OR intro_content LIKE '%Learning Mode%';

UPDATE category_translations SET
    description = REPLACE(description, 'Learning Mode', 'ShadowTools'),
    seo_title = REPLACE(seo_title, 'Learning Mode', 'ShadowTools'),
    seo_description = REPLACE(seo_description, 'Learning Mode', 'ShadowTools'),
    intro_content = REPLACE(intro_content, 'Learning Mode', 'ShadowTools')
WHERE description LIKE '%Learning Mode%' OR seo_title LIKE '%Learning Mode%' OR seo_description LIKE '%Learning Mode%' OR intro_content LIKE '%Learning Mode%';

UPDATE tool_translations SET
    short_description = REPLACE(short_description, 'Learning Mode', 'ShadowTools'),
    description = REPLACE(description, 'Learning Mode', 'ShadowTools'),
    seo_title = REPLACE(seo_title, 'Learning Mode', 'ShadowTools'),
    seo_description = REPLACE(seo_description, 'Learning Mode', 'ShadowTools'),
    limitations = REPLACE(limitations, 'Learning Mode', 'ShadowTools')
WHERE short_description LIKE '%Learning Mode%' OR description LIKE '%Learning Mode%' OR seo_title LIKE '%Learning Mode%'
   OR seo_description LIKE '%Learning Mode%' OR limitations LIKE '%Learning Mode%';

UPDATE tool_content_sections SET
    title_en = REPLACE(title_en, 'Learning Mode', 'ShadowTools'),
    title_kh = REPLACE(title_kh, 'Learning Mode', 'ShadowTools'),
    body_html_en = REPLACE(body_html_en, 'Learning Mode', 'ShadowTools'),
    body_html_kh = REPLACE(body_html_kh, 'Learning Mode', 'ShadowTools')
WHERE title_en LIKE '%Learning Mode%' OR title_kh LIKE '%Learning Mode%'
   OR body_html_en LIKE '%Learning Mode%' OR body_html_kh LIKE '%Learning Mode%';

UPDATE tool_definitions SET
    short_description = REPLACE(short_description, 'Learning Mode', 'ShadowTools'),
    limitations = REPLACE(limitations, 'Learning Mode', 'ShadowTools'),
    seo_title = REPLACE(seo_title, 'Learning Mode', 'ShadowTools'),
    seo_description = REPLACE(seo_description, 'Learning Mode', 'ShadowTools'),
    keywords = REPLACE(keywords, 'Learning Mode', 'ShadowTools')
WHERE short_description LIKE '%Learning Mode%' OR limitations LIKE '%Learning Mode%' OR seo_title LIKE '%Learning Mode%'
   OR seo_description LIKE '%Learning Mode%' OR keywords LIKE '%Learning Mode%';
