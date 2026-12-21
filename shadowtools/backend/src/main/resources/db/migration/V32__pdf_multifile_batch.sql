-- Multi-file batches for the curated single-input PDF tools: files.max 1 -> 50 and a plural upload label.
-- CatalogSyncService rewrites definition_json from catalog/*.json at startup; this keeps existing databases consistent
-- with those files even before the next sync. Tools that already take several inputs (tiff-to-pdf, merge...) and
-- tools that need exactly 2 files (pdf-comparison) keep their own limits because they are not in the slug lists.
-- Plain REPLACE() on the exact compact JSON the catalog sync writes, so it behaves the same on PostgreSQL and H2.
UPDATE tool_definitions
SET definition_json = REPLACE(definition_json, '"label":"PDF file","accept":[".pdf"],"min":1,"max":1}', '"label":"PDF files","accept":[".pdf"],"min":1,"max":50}')
WHERE slug IN ('compress-pdf', 'convert-pdf-to-grayscale', 'extract-pdf-images', 'flatten-pdf', 'ocr-pdf', 'pdf-to-excel', 'pdf-to-html',
               'pdf-to-pdfa', 'pdf-to-powerpoint', 'pdf-to-word', 'redact-pdf', 'remove-watermark', 'repair-pdf', 'verify-pdf-signature')
  AND definition_json IS NOT NULL;

UPDATE tool_definitions
SET definition_json = REPLACE(definition_json, '"label":"Word document","accept":[".docx",".doc"],"min":1,"max":1}', '"label":"Word files","accept":[".docx",".doc"],"min":1,"max":50}')
WHERE slug = 'word-to-pdf' AND definition_json IS NOT NULL;

UPDATE tool_definitions
SET definition_json = REPLACE(definition_json, '"label":"Excel workbook","accept":[".xlsx",".xls"],"min":1,"max":1}', '"label":"Excel files","accept":[".xlsx",".xls"],"min":1,"max":50}')
WHERE slug = 'excel-to-pdf' AND definition_json IS NOT NULL;

UPDATE tool_definitions
SET definition_json = REPLACE(REPLACE(definition_json,
        '"label":"PowerPoint presentation","accept":[".pptx",".ppt"],"min":1,"max":1}', '"label":"PowerPoint files","accept":[".pptx",".ppt"],"min":1,"max":50}'),
        '"label":"Presentation","accept":[".pptx",".ppt"],"min":1,"max":1}', '"label":"PowerPoint files","accept":[".pptx",".ppt"],"min":1,"max":50}')
WHERE slug = 'powerpoint-to-pdf' AND definition_json IS NOT NULL;

UPDATE tool_definitions
SET definition_json = REPLACE(definition_json, '"label":"SVG file","accept":[".svg"],"min":1,"max":1}', '"label":"SVG files","accept":[".svg"],"min":1,"max":50}')
WHERE slug = 'svg-to-pdf' AND definition_json IS NOT NULL;

UPDATE tool_definitions
SET definition_json = REPLACE(definition_json, '"label":"Markdown file","accept":[".md",".markdown",".txt"],"min":1,"max":1}', '"label":"Markdown files","accept":[".md",".markdown",".txt"],"min":1,"max":50}')
WHERE slug = 'markdown-to-pdf' AND definition_json IS NOT NULL;

-- Multi-file jobs return per-file items in meta_json (up to 100 entries); the old 2000-char column is too small.
ALTER TABLE processing_jobs ALTER COLUMN meta_json TYPE VARCHAR(20000);
