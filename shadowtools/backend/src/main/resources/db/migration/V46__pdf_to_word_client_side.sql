-- Move pdf-to-word to browser-side execution (CLIENT_SIDE via pdfToDocxResult in shadowtools-frontend).
UPDATE tool_definitions
SET strategy = 'CLIENT_SIDE', engine_code = 'pdf-to-word'
WHERE slug = 'pdf-to-word';
