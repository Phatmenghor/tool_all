-- Removes schema from V15 that no code reads or writes (finding #15). Approved by the owner on 2026-12-27
-- after a test-restored backup; all nine tables were empty and all five columns null. Children go first, no CASCADE.
DROP TABLE IF EXISTS tool_option_choices;
DROP TABLE IF EXISTS tool_options;
DROP TABLE IF EXISTS tool_upload_config;
DROP TABLE IF EXISTS tool_processing_config;
DROP TABLE IF EXISTS tool_formats;
DROP TABLE IF EXISTS tool_steps;
DROP TABLE IF EXISTS tool_limitations;
DROP TABLE IF EXISTS tool_related;
DROP TABLE IF EXISTS tool_stats_daily;

ALTER TABLE tool_categories DROP COLUMN IF EXISTS image_url;
ALTER TABLE tool_definitions DROP COLUMN IF EXISTS thumbnail_file_id;
ALTER TABLE tool_definitions DROP COLUMN IF EXISTS banner_file_id;
ALTER TABLE tool_content_sections DROP COLUMN IF EXISTS subtitle_en;
ALTER TABLE tool_content_sections DROP COLUMN IF EXISTS subtitle_kh;
