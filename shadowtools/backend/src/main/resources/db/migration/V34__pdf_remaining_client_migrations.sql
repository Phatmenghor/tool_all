-- Second wave of PDF tools that now run fully in the browser (CLIENT_SIDE):
-- convert-pdf-to-grayscale, ocr-pdf, svg-to-pdf, verify-pdf-signature, flatten-pdf, html-to-pdf, redact-pdf.
-- repair-pdf intentionally stays SERVER_PYTHON (qpdf-wasm cannot rebuild damaged xref tables).
-- The Python worker engines stay in place as a fallback / regression baseline.
-- CatalogSyncService also rewrites the strategy from catalog/*.json at startup; this keeps existing databases consistent first.
UPDATE tool_definitions
SET strategy = 'CLIENT_SIDE'
WHERE slug IN ('convert-pdf-to-grayscale', 'ocr-pdf', 'svg-to-pdf', 'verify-pdf-signature', 'flatten-pdf', 'html-to-pdf', 'redact-pdf');
