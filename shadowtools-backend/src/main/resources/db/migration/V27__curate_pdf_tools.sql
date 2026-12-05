-- Curate PDF Tools down to the 62 flagship, non-duplicate tools (61 server-side + the client-side pdf-reader).
-- Only tools in the PDF category (cat_pdf) that are NOT in the allowlist are removed, together with every dependent row.
-- Image Tools (cat_image) and Developer Tools (cat_dev) are never touched. V1-V26 are unchanged.

CREATE TEMPORARY TABLE tmp_keep_pdf_slugs (slug VARCHAR(255) PRIMARY KEY) ON COMMIT DROP;
INSERT INTO tmp_keep_pdf_slugs (slug) VALUES
    ('pdf-to-word'),
    ('pdf-to-excel'),
    ('pdf-to-powerpoint'),
    ('pdf-to-jpg'),
    ('pdf-to-png'),
    ('pdf-to-webp'),
    ('pdf-to-txt'),
    ('pdf-to-csv'),
    ('pdf-to-html'),
    ('pdf-to-markdown'),
    ('pdf-to-json'),
    ('pdf-to-pdfa'),
    ('word-to-pdf'),
    ('excel-to-pdf'),
    ('powerpoint-to-pdf'),
    ('jpg-to-pdf'),
    ('png-to-pdf'),
    ('webp-to-pdf'),
    ('tiff-to-pdf'),
    ('svg-to-pdf'),
    ('html-to-pdf'),
    ('markdown-to-pdf'),
    ('text-to-pdf'),
    ('merge-pdf'),
    ('split-pdf'),
    ('split-pdf-by-page-count'),
    ('split-pdf-by-file-size'),
    ('extract-pdf-pages'),
    ('delete-pdf-pages'),
    ('rearrange-pdf-pages'),
    ('rotate-pdf'),
    ('reverse-pdf-pages'),
    ('crop-pdf'),
    ('resize-pdf-pages'),
    ('add-page-numbers'),
    ('add-headers-and-footers'),
    ('watermark-pdf'),
    ('remove-watermark'),
    ('add-text-to-pdf'),
    ('add-images-to-pdf'),
    ('n-up-pdf'),
    ('pdf-booklet-maker'),
    ('compress-pdf'),
    ('flatten-pdf'),
    ('repair-pdf'),
    ('convert-pdf-to-grayscale'),
    ('protect-pdf'),
    ('unlock-pdf'),
    ('redact-pdf'),
    ('remove-pdf-metadata'),
    ('ocr-pdf'),
    ('sign-pdf'),
    ('verify-pdf-signature'),
    ('fill-pdf-forms'),
    ('flatten-pdf-forms'),
    ('extract-pdf-text'),
    ('extract-pdf-images'),
    ('extract-pdf-tables'),
    ('pdf-comparison'),
    ('pdf-metadata-viewer'),
    ('pdf-metadata-editor'),
    ('pdf-reader');

CREATE TEMPORARY TABLE tmp_removed_pdf_tools ON COMMIT DROP AS
SELECT td.id, td.slug
FROM tool_definitions td
JOIN tool_categories c ON c.id = td.category_id
WHERE c.code = 'cat_pdf'
  AND td.slug NOT IN (SELECT slug FROM tmp_keep_pdf_slugs);

-- self references (kept tools must not point at a removed one)
UPDATE tool_definitions SET merged_into_id = NULL WHERE merged_into_id IN (SELECT id FROM tmp_removed_pdf_tools);
UPDATE tool_definitions SET preset_of_id = NULL WHERE preset_of_id IN (SELECT id FROM tmp_removed_pdf_tools);

-- dependent rows
DELETE FROM tool_option_choices WHERE option_id IN (SELECT id FROM tool_options WHERE tool_id IN (SELECT id FROM tmp_removed_pdf_tools));
DELETE FROM tool_options WHERE tool_id IN (SELECT id FROM tmp_removed_pdf_tools);
DELETE FROM tool_translations WHERE tool_id IN (SELECT id FROM tmp_removed_pdf_tools);
DELETE FROM tool_upload_config WHERE tool_id IN (SELECT id FROM tmp_removed_pdf_tools);
DELETE FROM tool_processing_config WHERE tool_id IN (SELECT id FROM tmp_removed_pdf_tools);
DELETE FROM tool_steps WHERE tool_id IN (SELECT id FROM tmp_removed_pdf_tools);
DELETE FROM tool_faqs WHERE tool_id IN (SELECT id FROM tmp_removed_pdf_tools);
DELETE FROM tool_formats WHERE tool_id IN (SELECT id FROM tmp_removed_pdf_tools);
DELETE FROM tool_limitations WHERE tool_id IN (SELECT id FROM tmp_removed_pdf_tools);
DELETE FROM tool_content_sections WHERE tool_id IN (SELECT id FROM tmp_removed_pdf_tools);
DELETE FROM tool_related WHERE tool_id IN (SELECT id FROM tmp_removed_pdf_tools)
    OR related_tool_id IN (SELECT id FROM tmp_removed_pdf_tools);
DELETE FROM favorite_tools WHERE tool_id IN (SELECT id FROM tmp_removed_pdf_tools);
DELETE FROM tool_stats_daily WHERE tool_id IN (SELECT id FROM tmp_removed_pdf_tools);

DELETE FROM tool_definitions WHERE id IN (SELECT id FROM tmp_removed_pdf_tools);

-- keep the category's planned count in step with the curated list
UPDATE tool_categories SET planned_tools = 62 WHERE code = 'cat_pdf';
