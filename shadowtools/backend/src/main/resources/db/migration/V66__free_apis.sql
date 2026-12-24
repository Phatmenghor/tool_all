-- V66: Free APIs becomes its own subcategory under Developer Tools.

-- The Free REST API Playground (slug free-api) moves out of API Tools; its URL and slug are unchanged.

INSERT INTO tool_categories (id, version, created_at, code, name, slug, icon, description, sort_order, status, planned_tools, level, featured, seo_title, seo_description, intro_content, parent_id)
SELECT '854698b2-cadc-88c9-80a3-30ee49b46cc0', 0, CURRENT_TIMESTAMP, 'cat_free_apis', 'Free APIs', 'free-apis', 'Plug', 'Free hosted REST APIs you can call right away, with documentation, a playground and your own API keys.', 7, 'ACTIVE', 1, 1, FALSE, 'Free APIs', 'Free hosted REST APIs with documentation, a playground and API keys.', 'Free hosted REST APIs you can call right away, with documentation, a playground and your own API keys.', p.id
FROM tool_categories p WHERE p.slug = 'developer-tools' AND NOT EXISTS (SELECT 1 FROM tool_categories c WHERE c.slug = 'free-apis');

INSERT INTO category_translations (id, version, created_at, category_id, locale, name, description, seo_title, seo_description, intro_content, needs_review)
SELECT 'f024e3e8-d77b-86bf-8d22-77e849b8be9f', 0, CURRENT_TIMESTAMP, c.id, 'en', 'Free APIs', 'Free hosted REST APIs you can call right away, with documentation, a playground and your own API keys.', 'Free APIs', 'Free hosted REST APIs with documentation, a playground and API keys.', 'Free hosted REST APIs you can call right away, with documentation, a playground and your own API keys.', FALSE
FROM tool_categories c WHERE c.slug = 'free-apis' AND NOT EXISTS (SELECT 1 FROM category_translations t WHERE t.category_id = c.id AND t.locale = 'en');

INSERT INTO category_translations (id, version, created_at, category_id, locale, name, description, seo_title, seo_description, intro_content, needs_review)
SELECT 'c15c2b82-f503-8f42-83b9-84694edb8d60', 0, CURRENT_TIMESTAMP, c.id, 'kh', 'API ឥតគិតថ្លៃ', 'REST API ឥតគិតថ្លៃដែលអ្នកអាចហៅប្រើបានភ្លាមៗ មានឯកសារ កន្លែងសាកល្បង និងសោ APIផ្ទាល់ខ្លួន។', 'API ឥតគិតថ្លៃ', 'REST API ឥតគិតថ្លៃ មានឯកសារ កន្លែងសាកល្បង និងសោ API។', 'REST API ឥតគិតថ្លៃដែលអ្នកអាចហៅប្រើបានភ្លាមៗ មានឯកសារ កន្លែងសាកល្បង និងសោ API ផ្ទាល់ខ្លួន។', TRUE
FROM tool_categories c WHERE c.slug = 'free-apis' AND NOT EXISTS (SELECT 1 FROM category_translations t WHERE t.category_id = c.id AND t.locale = 'kh');

UPDATE tool_definitions
SET subcategory_id = (SELECT id FROM tool_categories WHERE slug = 'free-apis'), group_id = NULL, sort_order = 1
WHERE slug = 'free-api' AND EXISTS (SELECT 1 FROM tool_categories WHERE slug = 'free-apis');
