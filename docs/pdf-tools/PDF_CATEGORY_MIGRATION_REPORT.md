# PDF category - client-side migration report (final)

## Final split of the 62 curated PDF tools

| Strategy | Before wave 2 | **Final** |
|---|---|---|
| `CLIENT_SIDE` (browser) | 47 | **54** |
| `SERVER_PYTHON` | 15 | **8** |

Wave 1 (V33): extract-pdf-images, tiff-to-pdf, markdown-to-pdf, pdf-to-html, pdf-to-excel, pdf-to-powerpoint.
Wave 2 (V34): convert-pdf-to-grayscale, ocr-pdf, svg-to-pdf, verify-pdf-signature, flatten-pdf, html-to-pdf, redact-pdf.

Correction: an earlier version of this report said html-to-pdf was not among the 62. That was wrong - it is in `PDF_62` and `pdf-master-243.json`; it is now migrated.

## Decisions - wave 2 (15 tools in scope)

| Tool | Decision | Evidence |
|---|---|---|
| convert-pdf-to-grayscale | **CLIENT_SIDE** | pdf.js render (72/150/300 dpi) -> luminance 0.299R+0.587G+0.114B -> 8-bit gray PNG -> pdf-lib, multi-page, multi-file. Test re-renders the output and asserts every pixel has R===G===B (0 coloured pixels, 2 pages). |
| ocr-pdf | **CLIENT_SIDE** | tesseract.js with a **self-hosted** worker, WASM core and language data (`public/tesseract`, `public/tessdata`: eng, khm) - no CDN. Original page is kept; words are added as an invisible layer (text render mode 3) with pdf-lib. Test on `test-pdfs/ocr-pdf.pdf` recognises "OCR SAMPLE 2026 - #4401 / Verified bitmap sample for OCR and Image Extraction", pdf.js extracts the words from the output, and `3 Tr` is asserted in the content stream. Per-page progress is shown in the batch UI. Limit: Helvetica cannot hold Khmer glyphs, so Khmer words are recognised and returned in the result text/warning but are not added to the invisible layer (needs an embedded font). |
| svg-to-pdf | **CLIENT_SIDE** | svg2pdf.js (ES build) + jsPDF. Test asserts no image XObjects (vector), one page per SVG for multi-file, A4 page option, rejects non-SVG. Scripts, `foreignObject`, event handlers and remote hrefs are stripped first. Test-only shim for jsdom's missing `getBBox`. |
| verify-pdf-signature | **CLIENT_SIDE** | pkijs + asn1js. `/ByteRange` + `/Contents` -> CMS SignedData; digest compared with a fresh hash of the signed bytes, signature verified, signer CN / issuer / serial / validity reported, `covers_whole_document` computed. Fixtures made with pyHanko: valid, tampered (digest mismatch detected), appended-after-signing (integrity true, covers whole document false), unsigned. Trust is evaluated **only** against a PEM the user uploads; the UI says browsers cannot read the OS trust store. Revocation is not checked. |
| flatten-pdf | **CLIENT_SIDE** | pdf-lib: form fields get appearances, then every widget **and** annotation with a normal appearance (Stamp, FreeText, ...) is baked in place with the PDF 12.5.5 matrix; `/Annots` and `/AcroForm` are removed. Test fixture has 2 widgets + Stamp + FreeText: after flatten 0 annotations, no AcroForm, appearance still painted. |
| html-to-pdf | **CLIENT_SIDE** | DOMPurify with the same allow-list as Python `_Sanitizer` (no script/style/svg/iframe, no href/src, no `url()`/`@import`/`expression` styles) + own jsPDF layout (real selectable text, multi-page). Multi-file .html and pasted HTML. Tests: sanitiser parity, script text never in output, pagination. |
| redact-pdf | **CLIENT_SIDE** (gate passed) | `@embedpdf/pdfium` `EPDFText_RedactInRect` removes the glyphs from the content stream. The engine re-extracts the saved file with pdf.js and **refuses to return it** if any redacted string is still extractable. Independently confirmed on the output with PyMuPDF and `pdftotext`: "Alice Johnson", "123-45-6789" and the email are gone; "Salary" etc. remain; raw bytes contain none of them. Terms are literal (case-insensitive), plus email/phone regex. |
| repair-pdf | **SERVER_PYTHON** (gate failed) | `@neslinesli93/qpdf-wasm` 0.3.1 exits with status 2 ("can't find startxref", "expected n n obj") on a truncated PDF and on a PDF with shifted xref offsets, both of which native qpdf and PyMuPDF recover (and which pdf.js opens). The WASM build performs no xref reconstruction, so it would be a fidelity downgrade. Package removed. |
| compress-pdf, remove-watermark, pdf-to-pdfa, pdf-to-word, word-to-pdf, excel-to-pdf, powerpoint-to-pdf | **SERVER_PYTHON** (as instructed) | Python handlers untouched. |

## Backend / catalog

`client-manifest.json` (54 engines) regenerated and copied to the backend; `strategy: CLIENT_SIDE` set for the 7 slugs in `pdf-master-243.json`, `pdf-platform-extra.json` and `tools.json`; Flyway `V34__pdf_remaining_client_migrations.sql`; `CatalogApiTest` client-slug list extended. V1-V33 and the Python worker are unchanged.

## Libraries added (all permitted licences; mupdf not used)

tesseract.js (Apache-2.0), jspdf (MIT), svg2pdf.js (MIT), dompurify (MPL-2.0 / Apache-2.0), pkijs (BSD-3-Clause), asn1js (BSD-3-Clause), @embedpdf/pdfium (MIT, bundles Apache-2.0 PDFium). Dev only: @napi-rs/canvas (MIT), @tesseract.js-data/eng (MIT). All are loaded with dynamic `import()` inside their engines; self-hosted assets live in `public/tesseract`, `public/tessdata`, `public/wasm`.
