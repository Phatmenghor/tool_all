-- The Free API is two tools under Developer Tools > Free APIs: E-commerce (slug free-api, unchanged) and Movie.
-- Portable SQL (H2 + PostgreSQL).

INSERT INTO tool_definitions (id, code, name, slug, short_description, seo_title, seo_description, sort_order, use_count, is_deleted, version, created_at, strategy, engine, status, active, version_label, limitations, definition_json, enabled, published, archived, new_flag, popular_flag, engine_code, category_id, subcategory_id, featured)
SELECT '7f7639ca-398b-58ac-84c5-f07cc2102d98', 'devt_free_movie', 'Free Movie API', 'free-movie-api', 'Practice REST with sample movies, actors and genres. Try requests and changes in your own free sandbox.', 'Free Movie API Online - Free Developer Tool | ShadowTools', 'Practice REST with sample movies, actors and genres. Try requests and changes in your own free sandbox.', 2, 0, FALSE, version, created_at, strategy, engine, status, active, version_label, limitations, definition_json, enabled, published, archived, new_flag, popular_flag, engine_code, category_id, subcategory_id, featured
FROM tool_definitions WHERE slug = 'free-api' AND NOT EXISTS (SELECT 1 FROM tool_definitions t WHERE t.slug = 'free-movie-api');

UPDATE tool_definitions SET name = 'Free E-commerce API', short_description = 'Practice REST with sample products, categories and orders. Try requests and changes in your own free sandbox.', seo_title = 'Free E-commerce API Online - Free Developer Tool | ShadowTools', seo_description = 'Practice REST with sample products, categories and orders. Try requests and changes in your own free sandbox.'
WHERE slug = 'free-api';

UPDATE tool_translations SET name = 'Free E-commerce API', short_description = 'Practice REST with sample products, categories and orders. Try requests and changes in your own free sandbox.', seo_title = 'Free E-commerce API Online - Free Developer Tool | ShadowTools', seo_description = 'Practice REST with sample products, categories and orders. Try requests and changes in your own free sandbox.'
WHERE locale = 'en' AND tool_id = (SELECT id FROM tool_definitions WHERE slug = 'free-api');

UPDATE tool_translations SET name = 'API ពាណិជ្ជកម្មអេឡិចត្រូនិកឥតគិតថ្លៃ', short_description = 'សាកល្បង REST API ជាមួយទិន្នន័យផលិតផល ប្រភេទ និងការបញ្ជាទិញ ដោយឥតគិតថ្លៃ។'
WHERE locale = 'kh' AND tool_id = (SELECT id FROM tool_definitions WHERE slug = 'free-api');

INSERT INTO tool_translations (id, version, created_at, is_deleted, tool_id, locale, name, short_description, seo_title, seo_description, needs_review)
SELECT 'a65d2ded-7801-5184-b310-1426e0dd18ba', 0, CURRENT_TIMESTAMP, FALSE, t.id, 'en', 'Free Movie API', 'Practice REST with sample movies, actors and genres. Try requests and changes in your own free sandbox.', 'Free Movie API Online - Free Developer Tool | ShadowTools', 'Practice REST with sample movies, actors and genres. Try requests and changes in your own free sandbox.', FALSE
FROM tool_definitions t WHERE t.slug = 'free-movie-api' AND NOT EXISTS (SELECT 1 FROM tool_translations x WHERE x.tool_id = t.id AND x.locale = 'en');

INSERT INTO tool_translations (id, version, created_at, is_deleted, tool_id, locale, name, short_description, seo_title, seo_description, needs_review)
SELECT '1f892bbb-3fe3-580d-8ad6-ee805f1f4ae2', 0, CURRENT_TIMESTAMP, FALSE, t.id, 'kh', 'API ភាពយន្តឥតគិតថ្លៃ', 'សាកល្បង REST API ជាមួយទិន្នន័យភាពយន្ត តួសម្ដែង និងប្រភេទរឿង ដោយឥតគិតថ្លៃ។', NULL, NULL, FALSE
FROM tool_definitions t WHERE t.slug = 'free-movie-api' AND NOT EXISTS (SELECT 1 FROM tool_translations x WHERE x.tool_id = t.id AND x.locale = 'kh');

INSERT INTO tool_faqs (id, created_at, tool_id, version, is_deleted, question_en, question_kh, answer_html_en, answer_html_kh, sort_order, active)
SELECT 'ca2b71f9-9c7b-53fe-af3b-3555484b3f75', CURRENT_TIMESTAMP, (SELECT id FROM tool_definitions WHERE slug = 'free-movie-api'), version, is_deleted, question_en, question_kh, answer_html_en, answer_html_kh, sort_order, active FROM tool_faqs
WHERE tool_id = (SELECT id FROM tool_definitions WHERE slug = 'free-api') AND question_en = 'Is it free?' AND NOT EXISTS (SELECT 1 FROM tool_faqs x WHERE x.id = 'ca2b71f9-9c7b-53fe-af3b-3555484b3f75');

INSERT INTO tool_faqs (id, created_at, tool_id, version, is_deleted, question_en, question_kh, answer_html_en, answer_html_kh, sort_order, active)
SELECT '26a3eecb-85d7-594a-b135-41e2cafeaba3', CURRENT_TIMESTAMP, (SELECT id FROM tool_definitions WHERE slug = 'free-movie-api'), version, is_deleted, question_en, question_kh, answer_html_en, answer_html_kh, sort_order, active FROM tool_faqs
WHERE tool_id = (SELECT id FROM tool_definitions WHERE slug = 'free-api') AND question_en = 'How long do changes last?' AND NOT EXISTS (SELECT 1 FROM tool_faqs x WHERE x.id = '26a3eecb-85d7-594a-b135-41e2cafeaba3');

INSERT INTO tool_faqs (id, created_at, tool_id, version, is_deleted, question_en, question_kh, answer_html_en, answer_html_kh, sort_order, active)
SELECT '36af3cbe-646f-5f4f-a548-5586079bc5ec', CURRENT_TIMESTAMP, (SELECT id FROM tool_definitions WHERE slug = 'free-movie-api'), version, is_deleted, question_en, question_kh, answer_html_en, answer_html_kh, sort_order, active FROM tool_faqs
WHERE tool_id = (SELECT id FROM tool_definitions WHERE slug = 'free-api') AND question_en = 'Can I use real personal data?' AND NOT EXISTS (SELECT 1 FROM tool_faqs x WHERE x.id = '36af3cbe-646f-5f4f-a548-5586079bc5ec');

UPDATE tool_categories SET planned_tools = 2 WHERE slug = 'free-apis';
