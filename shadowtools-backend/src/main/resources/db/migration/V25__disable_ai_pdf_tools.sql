-- Completely remove all 25 AI_PROVIDER tools, the ai-pdf-tools category, and AI usage/log tables.
DELETE FROM tool_translations WHERE tool_id IN (SELECT id FROM tool_definitions WHERE strategy = 'AI_PROVIDER');
DELETE FROM tool_options WHERE tool_id IN (SELECT id FROM tool_definitions WHERE strategy = 'AI_PROVIDER');
DELETE FROM tool_upload_config WHERE tool_id IN (SELECT id FROM tool_definitions WHERE strategy = 'AI_PROVIDER');
DELETE FROM tool_processing_config WHERE tool_id IN (SELECT id FROM tool_definitions WHERE strategy = 'AI_PROVIDER');
DELETE FROM tool_steps WHERE tool_id IN (SELECT id FROM tool_definitions WHERE strategy = 'AI_PROVIDER');
DELETE FROM tool_faqs WHERE tool_id IN (SELECT id FROM tool_definitions WHERE strategy = 'AI_PROVIDER');
DELETE FROM tool_formats WHERE tool_id IN (SELECT id FROM tool_definitions WHERE strategy = 'AI_PROVIDER');
DELETE FROM tool_limitations WHERE tool_id IN (SELECT id FROM tool_definitions WHERE strategy = 'AI_PROVIDER');
DELETE FROM tool_content_sections WHERE tool_id IN (SELECT id FROM tool_definitions WHERE strategy = 'AI_PROVIDER');
DELETE FROM tool_related WHERE tool_id IN (SELECT id FROM tool_definitions WHERE strategy = 'AI_PROVIDER') OR related_tool_id IN (SELECT id FROM tool_definitions WHERE strategy = 'AI_PROVIDER');
DELETE FROM favorite_tools WHERE tool_id IN (SELECT id FROM tool_definitions WHERE strategy = 'AI_PROVIDER');
DELETE FROM tool_stats_daily WHERE tool_id IN (SELECT id FROM tool_definitions WHERE strategy = 'AI_PROVIDER');
DELETE FROM tool_definitions WHERE strategy = 'AI_PROVIDER';

DELETE FROM category_translations WHERE category_id IN (SELECT id FROM tool_categories WHERE code = 'grp_pdf_08' OR slug = 'ai-pdf-tools');
DELETE FROM tool_categories WHERE code = 'grp_pdf_08' OR slug = 'ai-pdf-tools';

DROP TABLE IF EXISTS ai_execution_logs;
DROP TABLE IF EXISTS ai_daily_usage;
