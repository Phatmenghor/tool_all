-- Keep only working READY tools (187) in the database; remove all PLANNED and archived entries.
UPDATE tool_definitions SET merged_into_id = NULL WHERE merged_into_id IN (SELECT id FROM tool_definitions WHERE status != 'READY' OR archived = true);

DELETE FROM tool_translations WHERE tool_id IN (SELECT id FROM tool_definitions WHERE status != 'READY' OR archived = true);
DELETE FROM tool_options WHERE tool_id IN (SELECT id FROM tool_definitions WHERE status != 'READY' OR archived = true);
DELETE FROM tool_upload_config WHERE tool_id IN (SELECT id FROM tool_definitions WHERE status != 'READY' OR archived = true);
DELETE FROM tool_processing_config WHERE tool_id IN (SELECT id FROM tool_definitions WHERE status != 'READY' OR archived = true);
DELETE FROM tool_steps WHERE tool_id IN (SELECT id FROM tool_definitions WHERE status != 'READY' OR archived = true);
DELETE FROM tool_faqs WHERE tool_id IN (SELECT id FROM tool_definitions WHERE status != 'READY' OR archived = true);
DELETE FROM tool_formats WHERE tool_id IN (SELECT id FROM tool_definitions WHERE status != 'READY' OR archived = true);
DELETE FROM tool_limitations WHERE tool_id IN (SELECT id FROM tool_definitions WHERE status != 'READY' OR archived = true);
DELETE FROM tool_content_sections WHERE tool_id IN (SELECT id FROM tool_definitions WHERE status != 'READY' OR archived = true);
DELETE FROM tool_related WHERE tool_id IN (SELECT id FROM tool_definitions WHERE status != 'READY' OR archived = true)
    OR related_tool_id IN (SELECT id FROM tool_definitions WHERE status != 'READY' OR archived = true);
DELETE FROM favorite_tools WHERE tool_id IN (SELECT id FROM tool_definitions WHERE status != 'READY' OR archived = true);
DELETE FROM tool_stats_daily WHERE tool_id IN (SELECT id FROM tool_definitions WHERE status != 'READY' OR archived = true);

DELETE FROM tool_definitions WHERE status != 'READY' OR archived = true;
