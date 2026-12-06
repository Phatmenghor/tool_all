# PDF category: client-side migration report

Date: 2026-12-06. Scope: the 21 PDF tools that were `SERVER_PYTHON` before this change (62 curated PDF tools in total).

## Final split

| | Before | After |
|---|---|---|
| `CLIENT_SIDE` (browser) | 41 | **47** |
| `SERVER_PYTHON` | 21 | **15** |

The Python worker engines for all migrated tools are untouched (fallback / regression baseline).

## The 21 tools

| Tool | Result | Why / evidence |
|---|---|---|
| extract-pdf-images | **CLIENT_SIDE** | New engine (`src/tools/pdf/extract-images-engine.ts`) reads the PDF object graph with `@cantoo/pdf-lib`. JPEGs are saved byte-for-byte; Flate images are decoded and written as PNG (gray / RGB / palette / CMYK, with soft-mask alpha). Output for `test-pdfs/extract-pdf-images.pdf` is **pixel-identical to PyMuPDF** (3 of 3 images). No canvas, no upload. Chosen instead of `pdfjs-dist` operator-list rendering because it returns the *original* pictures, not a re-rendered copy. |
| tiff-to-pdf | **CLIENT_SIDE** | `utif2` decodes every frame (multi-page TIFF), frames become PNG and are placed with `@cantoo/pdf-lib`. Tested on `tiff-to-pdf.tiff`. |
| markdown-to-pdf | **CLIENT_SIDE** | `marked` lexer + own layout with pdf-lib standard fonts: headings, bold/italic/code, lists (nested), code blocks, tables, quotes, rules, links. Limit: standard fonts cover Latin-1 only, so other scripts (for example Khmer) print as `?`. The server engine has the same limit for its base fonts, so there is no regression; Khmer needs an embedded font. |
| pdf-to-html | **CLIENT_SIDE** | `pdfjs-dist` text + headings and the embedded pictures from the image engine (inlined as data URIs), escaped, no scripts. Layout is semantic (not absolutely positioned). |
| pdf-to-excel | **CLIENT_SIDE** | Reuses the browser table detector from Extract PDF Tables and writes a real `.xlsx` with `exceljs` (one sheet per table, numbers typed). Same approach as the server engine (PyMuPDF table finder). Falls back to text lines when no table is found. |
| pdf-to-powerpoint | **CLIENT_SIDE** | One slide per page, sized like the page, page image per slide (`pdfjs-dist` canvas render + `pptxgenjs`). This is exactly what the server engine does (page pixmap per slide). Renderer is injected in tests because canvas is browser-only. |
| compress-pdf | SERVER_PYTHON | Measured on `compress-pdf.pdf`: browser re-save with object streams 579,901 -> 580,074 bytes (**no saving**); Python 579,901 -> 16,487 bytes (**97.2 % saved**). Image re-encoding needs a native engine. |
| redact-pdf | SERVER_PYTHON | Security rule: true content removal is required (no cosmetic black boxes). No audited browser engine with real redaction (mupdf WASM) was added. Not migrated. |
| pdf-to-word | SERVER_PYTHON | `pdf2docx` rebuilds layout, fonts, images and tables. A browser export from text lines would be a clear downgrade. |
| pdf-to-pdfa | SERVER_PYTHON | Needs ISO PDF/A-2b XMP, output intent and font embedding. pdf-lib re-save changed `pdf-to-pdfa.pdf` 5,540 -> 5,372 bytes without any of that. |
| repair-pdf | SERVER_PYTHON | Real xref/stream repair is a native-parser job; pdf-lib only re-serialises a file it can already open. |
| remove-watermark | SERVER_PYTHON | Needs content-stream/XObject analysis; no browser library gives parity. |
| flatten-pdf | SERVER_PYTHON | Browser flattening exists only for AcroForm fields (`flatten-pdf-forms`, already client-side). The server tool also bakes annotations. |
| convert-pdf-to-grayscale | SERVER_PYTHON | Browser version would rasterise pages (blurry text, larger files) or hand-rewrite colour operators. |
| ocr-pdf | SERVER_PYTHON | `tesseract.js` was not installed or evaluated in this pass (WASM + language data size, Khmer accuracy, offline policy). Open item. |
| verify-pdf-signature | SERVER_PYTHON | A PKCS#7/CMS verifier (`pkijs` is installed) was not built in this pass. Open item. |
| svg-to-pdf | SERVER_PYTHON | `svg2pdf.js` + `jspdf` not added; vector sharpness cannot be verified without a real browser in CI. Open item. |
| word-to-pdf / excel-to-pdf / powerpoint-to-pdf | SERVER_PYTHON | Office layout (and legacy .doc/.xls/.ppt) needs LibreOffice. |

`html-to-pdf` is not part of the 62 curated tools, so it was not evaluated.

## Libraries added (all dynamically imported inside the engines)

`pako`, `utif2`, `marked`, `exceljs`, `pptxgenjs` (+ `@types/pako`, dev). Chunk sizes in the production build: exceljs ~0.9 MB, pptxgenjs ~0.29 MB, utif2 ~0.1 MB, each in its own async chunk loaded only when its tool runs. `docx`, `pkijs` and `asn1js` were not kept: they are only needed by the open items.
None is imported from a page module, so none is in the initial route bundle.

## Registration

`src/tools/pdf/catalog.ts` (`MIGRATED_PDF_TOOLS`), `src/tools/client-manifest.json` and `shadowtools-backend/.../catalog/client-manifest.json` regenerated; `pdf-master-243.json`, `pdf-platform-extra.json`, `tools.json` set to `CLIENT_SIDE`; Flyway `V33__pdf_client_migrations.sql`.
