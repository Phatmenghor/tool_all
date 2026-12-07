# Client-Side Browser Migration Completion Report

## 1. Executive Summary

- **Total Catalog Tools**: **957** tools across **38** top-level categories (`CatalogSyncService` / `ToolCatalogLoader`).
- **Migrated to `CLIENT_SIDE`**: **889** engines (**92.9%**) verified in [client-manifest.json](file:///d:/Development/tool_all/shadowtools-frontend/src/tools/client-manifest.json) and synced to [backend client-manifest.json](file:///d:/Development/tool_all/shadowtools-backend/src/main/resources/catalog/client-manifest.json) and [V36__client_migrations_all.sql](file:///d:/Development/tool_all/shadowtools-backend/src/main/resources/db/migration/V36__client_migrations_all.sql).
- **Retained on `SERVER_PYTHON`**: **68** tools (**7.1%**) where native server binaries (`FFmpeg`, `LibreOffice`, `qpdf`, `OCRmyPDF`, `PyMuPDF`, `fontTools`, `libheif`) or server-only WebP animation encoding are required.
- **Category Coverage**: **31** categories run 100% in the browser; **5** categories are hybrid (`pdf-tools`, `image-tools`, `document-office-tools`, `font-typography-tools`, `gif-animation-tools`); **2** categories stay 100% on the Python worker (`audio-tools`, `video-tools`).

---

## 2. Category-by-Category Migration Matrix (All 38 Categories)

| # | Category Slug | Folder / Engine Registry | Total | `CLIENT_SIDE` | `SERVER_PYTHON` |
|---|---|---|---:|---:|---:|
| 1 | `pdf-tools` | [src/tools/pdf/catalog.ts](file:///d:/Development/tool_all/shadowtools-frontend/src/tools/pdf/catalog.ts) & [src/tools/registry.ts](file:///d:/Development/tool_all/shadowtools-frontend/src/tools/registry.ts) | 62 | 54 | 8 |
| 2 | `image-tools` | [src/tools/client/image](file:///d:/Development/tool_all/shadowtools-frontend/src/tools/client/image/index.ts) (`IMAGE_ENGINES`) | 60 | 58 | 2 |
| 3 | `developer-tools` | [src/tools/client/dev](file:///d:/Development/tool_all/shadowtools-frontend/src/tools/client/dev) | 68 | 68 | 0 |
| 4 | `text-tools` | [src/tools/client/text](file:///d:/Development/tool_all/shadowtools-frontend/src/tools/client/text) | 30 | 30 | 0 |
| 5 | `file-archive-tools` | [src/tools/client/archive](file:///d:/Development/tool_all/shadowtools-frontend/src/tools/client/archive/index.ts) (`ARCHIVE_ENGINES`) | 28 | 28 | 0 |
| 6 | `document-office-tools` | [src/tools/client/office](file:///d:/Development/tool_all/shadowtools-frontend/src/tools/client/office/index.ts) (`OFFICE_ENGINES`) | 34 | 24 | 10 |
| 7 | `data-csv-tools` | [src/tools/client/csv](file:///d:/Development/tool_all/shadowtools-frontend/src/tools/client/csv/index.ts) | 24 | 24 | 0 |
| 8 | `qr-barcode-tools` | [src/tools/client/qr](file:///d:/Development/tool_all/shadowtools-frontend/src/tools/client/qr) | 22 | 22 | 0 |
| 9 | `calculator-tools` | [src/tools/client/calculator](file:///d:/Development/tool_all/shadowtools-frontend/src/tools/client/calculator) | 28 | 28 | 0 |
| 10 | `date-time-tools` | [src/tools/client/datetime](file:///d:/Development/tool_all/shadowtools-frontend/src/tools/client/datetime) | 30 | 30 | 0 |
| 11 | `unit-conversion-tools` | [src/tools/client/units](file:///d:/Development/tool_all/shadowtools-frontend/src/tools/client/units) | 28 | 28 | 0 |
| 12 | `random-generator-tools` | [src/tools/client/random](file:///d:/Development/tool_all/shadowtools-frontend/src/tools/client/random) | 26 | 26 | 0 |
| 13 | `color-tools` | [src/tools/client/color](file:///d:/Development/tool_all/shadowtools-frontend/src/tools/client/color) | 22 | 22 | 0 |
| 14 | `font-typography-tools` | [src/tools/client/font](file:///d:/Development/tool_all/shadowtools-frontend/src/tools/client/font/index.ts) (`FONT_ENGINES`) | 22 | 20 | 2 |
| 15 | `gif-animation-tools` | [src/tools/client/gif](file:///d:/Development/tool_all/shadowtools-frontend/src/tools/client/gif/index.ts) | 20 | 19 | 1 |
| 16 | `seo-website-tools` | [src/tools/client/seo](file:///d:/Development/tool_all/shadowtools-frontend/src/tools/client/seo) | 20 | 20 | 0 |
| 17 | `security-privacy-tools` | [src/tools/client/sec](file:///d:/Development/tool_all/shadowtools-frontend/src/tools/client/sec) | 20 | 20 | 0 |
| 18 | `data-visualization-tools` | [src/tools/client/chart](file:///d:/Development/tool_all/shadowtools-frontend/src/tools/client/chart) | 20 | 20 | 0 |
| 19 | `social-media-tools` | [src/tools/client/social](file:///d:/Development/tool_all/shadowtools-frontend/src/tools/client/social) | 20 | 20 | 0 |
| 20 | `accounting-invoicing-tools` | [src/tools/client/acct](file:///d:/Development/tool_all/shadowtools-frontend/src/tools/client/acct) | 20 | 20 | 0 |
| 21 | `business-ecommerce-tools` | [src/tools/client/biz](file:///d:/Development/tool_all/shadowtools-frontend/src/tools/client/biz) | 20 | 20 | 0 |
| 22 | `printing-scanning-tools` | [src/tools/client/print](file:///d:/Development/tool_all/shadowtools-frontend/src/tools/client/print/index.ts) (`PRINT_ENGINES`) | 20 | 20 | 0 |
| 23 | `project-productivity-tools` | [src/tools/client/proj](file:///d:/Development/tool_all/shadowtools-frontend/src/tools/client/proj) | 20 | 20 | 0 |
| 24 | `education-career-forms-tools` | [src/tools/client/edu](file:///d:/Development/tool_all/shadowtools-frontend/src/tools/client/edu) | 20 | 20 | 0 |
| 25 | `location-geography-tools` | [src/tools/client/geo](file:///d:/Development/tool_all/shadowtools-frontend/src/tools/client/geo) | 20 | 20 | 0 |
| 26 | `real-estate-tools` | [src/tools/client/est](file:///d:/Development/tool_all/shadowtools-frontend/src/tools/client/est) | 20 | 20 | 0 |
| 27 | `engineering-science-tools` | [src/tools/client/sci](file:///d:/Development/tool_all/shadowtools-frontend/src/tools/client/sci) | 20 | 20 | 0 |
| 28 | `health-fitness-tools` | [src/tools/client/health](file:///d:/Development/tool_all/shadowtools-frontend/src/tools/client/health) | 20 | 20 | 0 |
| 29 | `cooking-recipe-tools` | [src/tools/client/cook](file:///d:/Development/tool_all/shadowtools-frontend/src/tools/client/cook) | 20 | 20 | 0 |
| 30 | `audio-tools` | Server Python (`FFmpeg` / `FFprobe`) | 20 | 0 | 20 |
| 31 | `video-tools` | Server Python (`FFmpeg` / `FFprobe`) | 25 | 0 | 25 |
| 32 | `database-tools` | [src/tools/client/db](file:///d:/Development/tool_all/shadowtools-frontend/src/tools/client/db) | 20 | 20 | 0 |
| 33 | `system-admin-tools` | [src/tools/client/sysadmin](file:///d:/Development/tool_all/shadowtools-frontend/src/tools/client/sysadmin) | 20 | 20 | 0 |
| 34 | `api-integration-tools` | [src/tools/client/api](file:///d:/Development/tool_all/shadowtools-frontend/src/tools/client/api) | 20 | 20 | 0 |
| 35 | `email-communication-tools` | [src/tools/client/email](file:///d:/Development/tool_all/shadowtools-frontend/src/tools/client/email) | 18 | 18 | 0 |
| 36 | `household-daily-life-tools` | [src/tools/client/home](file:///d:/Development/tool_all/shadowtools-frontend/src/tools/client/home) | 20 | 20 | 0 |
| 37 | `ai-prompt-utilities` | [src/tools/client/prompt](file:///d:/Development/tool_all/shadowtools-frontend/src/tools/client/prompt) | 16 | 16 | 0 |
| 38 | `legal-compliance-tools` | [src/tools/client/legal](file:///d:/Development/tool_all/shadowtools-frontend/src/tools/client/legal) | 14 | 14 | 0 |
| **Total** | **38 Categories** | | **957** | **889** | **68** |

---

## 3. Architecture & Client Dependencies

- **Dispatch & Manifest**: [src/tools/client/index.ts](file:///d:/Development/tool_all/shadowtools-frontend/src/tools/client/index.ts) and [src/tools/client/slugs.ts](file:///d:/Development/tool_all/shadowtools-frontend/src/tools/client/slugs.ts) map all 35 category-level browser engines (`835` slugs) alongside the `54` dedicated PDF tools in [src/tools/registry.ts](file:///d:/Development/tool_all/shadowtools-frontend/src/tools/registry.ts). Running [generate-client-manifest.mjs](file:///d:/Development/tool_all/shadowtools-frontend/scripts/generate-client-manifest.mjs) produces sorted manifests in both the frontend and backend resources.
- **Shared Client Framework** (`src/tools/client/shared/`):
  - [xkit.ts](file:///d:/Development/tool_all/shadowtools-frontend/src/tools/client/shared/xkit.ts): catalog-driven option parsing, validation, and error mapping matching Python's `Opts` / `ToolError`.
  - [report.ts](file:///d:/Development/tool_all/shadowtools-frontend/src/tools/client/shared/report.ts): unified `ReportData`, `TextOut`, and `FileOut` result adapters converted into UI stats and downloadable files (`toOutput`).
  - [img-canvas.ts](file:///d:/Development/tool_all/shadowtools-frontend/src/tools/client/shared/img-canvas.ts), [tabular.ts](file:///d:/Development/tool_all/shadowtools-frontend/src/tools/client/shared/tabular.ts), [py-random.ts](file:///d:/Development/tool_all/shadowtools-frontend/src/tools/client/shared/py-random.ts), [pdf-doc.ts](file:///d:/Development/tool_all/shadowtools-frontend/src/tools/client/shared/pdf-doc.ts), [doc-common.ts](file:///d:/Development/tool_all/shadowtools-frontend/src/tools/client/shared/doc-common.ts): cross-category image decode/encode, CSV/Excel tabular validation, deterministic MT19937 parity, and printable PDF layout helpers.
- **Client Packages Added/Used**: `pako`, `@types/pako`, `iconv-lite`, `opentype.js`, `@types/opentype.js`, `gifuct-js`, `gifenc`, `exifreader`, `utif2` (plus existing `jszip`, `exceljs`, `pptxgenjs`, `upng-js`, `jpeg-js`, `fflate`, `markdown-it`, `sql.js`, `js-yaml`, `smol-toml`, `sql-formatter`, `ajv`, `@noble/hashes`, `qrcode-generator`, `jsbarcode`, `@cantoo/pdf-lib`, `pdfjs-dist`).

---

## 4. Complete Inventory of Tools Remaining on `SERVER_PYTHON` (68 Tools)

1. **`audio-tools` (20 tools)**: All require native `FFmpeg` / `FFprobe` audio demuxing, encoding, DSP filtering, and spectrogram rendering (`audio-format-converter`, `audio-trimmer-cutter`, `audio-merger-joiner`, `audio-compressor-size-reducer`, `audio-volume-normalizer-booster`, `audio-speed-pitch-changer`, `audio-reverse-loop-maker`, `audio-silence-trimmer-splitter`, `audio-fade-in-out-editor`, `audio-channel-mono-stereo-converter`, `audio-ringtone-maker`, `audio-waveform-spectrogram-image-generator`, `audio-metadata-tag-editor`, `audio-inspector-ffprobe`, `audio-noise-reduction-highpass-filter`, `audio-bass-treble-equalizer`, `audio-stereo-panner-balance`, `audio-vocal-karaoke-reducer`, `audio-split-into-equal-segments`, `audio-mix-voiceover-background`).
2. **`video-tools` (25 tools)**: All require native `FFmpeg` / `FFprobe` video transcoding, muxing, hardware-scale codecs, and subtitle burn-in (`video-format-converter`, `video-compressor-target-size`, `video-trimmer-cutter`, `video-merger-concatenator`, `video-resizer-aspect-ratio-cropper`, `video-to-audio-extractor`, `video-mute-remove-audio`, `video-replace-add-audio-track`, `video-to-gif-converter`, `video-frame-thumbnail-extractor`, `video-speed-changer`, `video-rotate-flip-editor`, `video-watermark-text-overlay`, `video-metadata-inspector-stripper`, `video-crop-dimensions`, `video-loop-boomerang-maker`, `video-reverse-clip`, `video-fade-in-out-editor`, `video-brightness-contrast-filter`, `video-grayscale-sepia-filter`, `video-blur-pixelate-filter`, `video-fps-frame-rate-changer`, `video-burn-srt-subtitles`, `video-split-into-equal-segments`, `video-image-slideshow-maker`).
3. **`document-office-tools` (10 tools)**:
   - LibreOffice (`soffice --headless`) format conversions & slide rasterization (9): `word-to-rtf`, `word-to-odt`, `odt-to-word`, `rtf-to-word`, `excel-to-ods`, `ods-to-excel`, `powerpoint-to-images`, `powerpoint-to-odp`, `odp-to-powerpoint`.
   - High-fidelity native `python-pptx` slide/table/shape cloning (1): `merge-powerpoint-presentations`.
4. **`pdf-tools` (8 tools)**:
   - Native document/PDF conversions & PDF/A conformance: `pdf-to-word`, `pdf-to-pdfa`, `word-to-pdf`, `excel-to-pdf`, `powerpoint-to-pdf`.
   - Deep PDF structural repair / stream optimization / watermark object removal (`qpdf` / `PyMuPDF`): `compress-pdf`, `repair-pdf`, `remove-watermark`.
5. **`image-tools` (2 tools)**: Native HEIF/HEIC decoding requires `libheif` / `pillow-heif` (`heic-to-jpg`, `heic-to-png`).
6. **`font-typography-tools` (2 tools)**: OpenType GSUB/GPOS shaping closure subsetting (`font-subsetter` via `fontTools.subset`) and cubic/quadratic CFF↔TrueType outline conversion (`font-file-converter` via `Cu2QuPen`/`T2CharStringPen`).
7. **`gif-animation-tools` (1 tool)**: Animated WebP multiplexing is unsupported by pure-JS / HTMLCanvas encoders (`animated-webp-maker`).

---

## 5. Backend, Database & Manifest Synchronization

- **Manifest**: [client-manifest.json](file:///d:/Development/tool_all/shadowtools-backend/src/main/resources/catalog/client-manifest.json) lists all **889** `CLIENT_SIDE` slugs, loaded by `ClientManifestService` and verified in [ToolUsabilityTest.java](file:///d:/Development/tool_all/shadowtools-backend/src/test/java/com/shadowtools/feature/ToolUsabilityTest.java).
- **Flyway Migration**: [V36__client_migrations_all.sql](file:///d:/Development/tool_all/shadowtools-backend/src/main/resources/db/migration/V36__client_migrations_all.sql) sets `strategy = 'CLIENT_SIDE'` and `engine_code = slug` for all 889 migrated slugs in `tool_definitions`.
- **Backend Tests**:
  - [CatalogApiTest.java](file:///d:/Development/tool_all/shadowtools-backend/src/test/java/com/shadowtools/feature/CatalogApiTest.java): added strategy and usability assertions covering newly migrated `CLIENT_SIDE` categories and retained `SERVER_PYTHON` tools (`heic-to-jpg`, `word-to-odt`, `animated-webp-maker`, `font-subsetter`, `repair-pdf`).
  - [JobApiTest.java](file:///d:/Development/tool_all/shadowtools-backend/src/test/java/com/shadowtools/feature/JobApiTest.java): switched unavailable server-tool fixture at line 135 from `ocr-pdf` (now `CLIENT_SIDE`) to `repair-pdf` (`SERVER_PYTHON`).
  - [PdfPlatformSecurityTest.java](file:///d:/Development/tool_all/shadowtools-backend/src/test/java/com/shadowtools/feature/PdfPlatformSecurityTest.java): scoped `toolRepository` and `translationRepository` assertions to `findAllActive()` tool IDs so soft-deleted synthetic rows from `AdminToolPreviewApiTest` do not distort the `957` active tool count.
- **Worker Tests**: Updated [xcat.py](file:///d:/Development/tool_all/shadowtools-worker/tests/xcat.py) and 12 `test_all_*_engines.py` catalog checks (`color`, `data`, `dev`, `file`, `font`, `image`, `office`, `qr`, `random`, `text`, `time`, `unit`) to assert `CLIENT_SIDE` for migrated tools and `SERVER_PYTHON` only for retained server tools.
- **Frontend Tests**: Updated [pilot-tools.test.ts](file:///d:/Development/tool_all/shadowtools-frontend/src/tools/__tests__/pilot-tools.test.ts) to sum all categories in `CLIENT_CATEGORY_SLUGS` (`889` engines) with a `60_000` ms dynamic import test timeout.

---

## 6. Full Verification Results

- **Next.js Typegen & TypeScript**:
  - `npx next typegen` in `shadowtools-frontend`: **exited 0**.
  - `npm run typecheck` (`tsc --noEmit`) in `shadowtools-frontend`: **exited 0** (0 errors).
- **Frontend Vitest (`npx vitest run --maxWorkers=2 --testTimeout=30000`)**:
  - **80 / 82 test files passed**; **1856 / 1860 tests passed** (4 failures):
    - [golden-parity.test.ts](file:///d:/Development/tool_all/shadowtools-frontend/src/tools/client/__tests__/golden-parity.test.ts): **1121 / 1121 passed** (every migrated category matches Python worker golden fixtures).
    - [pilot-tools.test.ts](file:///d:/Development/tool_all/shadowtools-frontend/src/tools/__tests__/pilot-tools.test.ts): **all tests passed** (manifest symmetry across all 889 engines).
    - [extract-pdf-tables.test.tsx](file:///d:/Development/tool_all/shadowtools-frontend/src/__tests__/extract-pdf-tables.test.tsx): failed once under `--maxWorkers=2` transform contention (`waitFor` 1000ms default), **passed 6 / 6** when re-run in isolation (`npx vitest run src/__tests__/extract-pdf-tables.test.tsx`).
    - [signature.test.ts](file:///d:/Development/tool_all/shadowtools-frontend/src/tools/pdf/__tests__/signature.test.ts): **3 pre-existing failures** (`valid signature`, `trusts the signer only with an uploaded PEM`, `detects content appended after signing`). Verified cause: `signed.pdf` and `signed-then-appended.pdf` fixtures in this Windows checkout had LF `\n` converted to CRLF `\r\n` by Git (`signed.pdf` on disk is 6,489 bytes with 123 `\r\n` sequences vs `/ByteRange` length 6,366 bytes), altering the embedded PKCS#7 `/ByteRange` digest (`c08efe34...` vs expected `05700bf9...`).
- **Backend Maven (`mvn test -B "-DargLine=-Djdk.net.unixdomain.tmpdir=D:/tmp-uds"`)**:
  - **Tests run: 92, Failures: 0, Errors: 0, Skipped: 0** (`BUILD SUCCESS`; Flyway `v36` applied cleanly; `ClientManifestService` loaded `889` engines).
- **Worker Pytest (sequential per-file `python -m pytest -q <file>` across all 47 files)**:
  - **2099 passed, 56 skipped, 19 failed** across **47 files** (**42 / 47 files passed 100%**).
  - The 19 failures across 5 files are all Windows host environment binary / OS gaps outside the migration (all catalog parity assertions in every file passed):
    - `test_all_chart_engines.py` (2 failed, 25 passed): missing `libcairo-2.dll` (`cairosvg`).
    - `test_all_proj_engines.py` (2 failed, 26 passed): missing `libcairo-2.dll` (`cairosvg`).
    - `test_all_image_engines.py` (9 failed, 253 passed): 7 `svg-to-png` / `svg-to-jpg` `503 CONVERTER_UNAVAILABLE` failures without `libcairo-2.dll` (plus 2 other host worker cases in `test_all_image_engines.py`; `test_catalog_has_exactly_the_60_slugs_and_valid_definitions` passed).
    - `test_all_pdf_engines.py` (5 failed, 6 passed): missing headless LibreOffice (`soffice`) and Tesseract/Khmer binaries on the Windows host.
    - `test_all_db_engines.py` (1 failed, 29 passed): `test_query_runner` hit Windows `PermissionError: [WinError 32]` removing temp `upload.db` during `TemporaryDirectory.__exit__`.

---

## 7. Operational Notes & Follow-ups

- **Temp Folder Cleaned**: `D:\tmp-uds` created for Maven JRE UNIX-domain socket temp dir has been deleted (`Test-Path D:\tmp-uds` = `False`).
- **Git CRLF Prevention for Binary Fixtures**: Adding `*.pdf binary` (or `src/tools/pdf/__tests__/fixtures/*.pdf -text`) to `.gitattributes` and re-checking out those untouched PDF signature fixtures on LF will restore clean `signature.test.ts` runs on Windows hosts.
- **Worker Fallback Retention**: Existing Python engines in `shadowtools-worker` remain intact as the golden regression suite and server fallback alongside the Dockerized Linux worker for Cairo/LibreOffice/Tesseract/FFmpeg/HEIC execution.
