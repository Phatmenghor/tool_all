-- Multi-file support for the 8 remaining single-file image tools: set files.max = 20 while keeping min and accept.
-- Uses REPLACE on compact JSON so Flyway behaves identically on PostgreSQL (runtime) and H2 (Maven tests), matching V32.
UPDATE tool_definitions
SET definition_json = REPLACE(
    definition_json,
    '"accept":[".jpg",".jpeg",".png",".webp",".bmp",".tif",".tiff",".gif"],"min":1,"max":1}',
    '"accept":[".jpg",".jpeg",".png",".webp",".bmp",".tif",".tiff",".gif"],"min":1,"max":20}'
)
WHERE slug IN (
    'resize-image',
    'crop-image',
    'image-to-base64',
    'blur-image-region',
    'image-metadata-viewer',
    'split-image-grid',
    'favicon-generator',
    'color-palette-extractor'
)
  AND definition_json IS NOT NULL
  AND definition_json LIKE '%"accept":[".jpg",".jpeg",".png",".webp",".bmp",".tif",".tiff",".gif"],"min":1,"max":1}%';
