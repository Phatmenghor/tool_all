-- PDF tools that now run fully in the browser (CLIENT_SIDE): extract-pdf-images, tiff-to-pdf, markdown-to-pdf,
-- pdf-to-html, pdf-to-excel, pdf-to-powerpoint. The Python worker engines stay in place as a fallback / regression baseline.
-- CatalogSyncService also rewrites the strategy from catalog/*.json at startup; this keeps existing databases consistent first.
UPDATE tool_definitions
SET strategy = 'CLIENT_SIDE'
WHERE slug IN ('extract-pdf-images', 'tiff-to-pdf', 'markdown-to-pdf', 'pdf-to-html', 'pdf-to-excel', 'pdf-to-powerpoint');
