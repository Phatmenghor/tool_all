# Shadow Tools — PDF Platform Final Verification Report

**Date:** 2026-12-02  
**Scope:** Complete PDF Platform Verification & 100% Completion Gate (no non-PDF categories started)

---

## 1. Executive Summary

- **Active Public PDF Categories:** 14 active (`level=0`) categories (plus 1 AI-only category `pdf-ai-tools` hidden publicly while AI tools are `ENGINE_UNAVAILABLE`, totaling **15 PDF categories** in the database).
- **READY Public PDF Tools Verified Live:** **187 / 187 PASS** (`0` failures across all 182 `SERVER_PYTHON` tools and 5 `CLIENT_SIDE` tools).
- **AI PDF Tools (25):** Kept `ENGINE_UNAVAILABLE` (`GET /api/v1/public/tools/summarize-pdf` -> `404`, `POST /api/v1/public/jobs` -> `409`) and explicitly excluded from completed scope because no AI provider credentials are configured.
- **Khmer OCR (`khm`):** `tesseract-lang` (4.1.0) installed; verified `eng` and `khm` traineddata with real Khmer-language scanned PDF (`test_khmer_ocr_with_khm_lang` passed).
- **Khmer Localization (API):** All **14/14** active public categories and **187/187** `READY` tools return real Khmer Unicode names & descriptions via `?lang=kh` and `Accept-Language: kh`.
- **Security & Concurrency:** Malformed PDF (`HTTP 400`), encrypted PDF without password (`HTTP 400`), invalid download token (`HTTP 404`), 8-way parallel job concurrency (`8/8` completed), and zero `/tmp/shadowtools*` temp-file leftovers.

---

## 2. Automated Test Suite Results

| Suite | Command | Result | Notes |
|---|---|---|---|
| Backend (Java 25 / Spring Boot) | `mvn -o clean test` | **34 passed, 0 failed, 0 skipped** | Includes `CatalogApiTest` EN/KH localization test and `PdfPlatformSecurityTest` (6 tests) |
| Worker (Python / FastAPI) | `.venv/bin/python -m pytest -q` | **70 passed, 1 skipped** | Includes `test_khmer_ocr_with_khm_lang`; 1 skipped in `test_convert_info.py:99` (LibreOffice-missing fallback skipped because LibreOffice is installed) |
| Frontend Typecheck | `npx tsc --noEmit` | **PASS (0 errors)** | — |
| Frontend Unit/Component Tests | `npm test` (Vitest) | **49 passed (7 files)** | Includes `pilot-tools.test.ts`, `tool-workspace.test.tsx`, `file-dropzone.test.tsx`, `options-form.test.tsx` |
| Frontend i18n Key Parity | `npm run i18n:check` | **PASS (49 keys)** | Verified across `en.json` and `kh.json` |

---

## 3. Khmer Localization & Browser QA

### Backend API Verification
- `GET /api/v1/public/categories?lang=kh`: **14/14** categories returned with Khmer Unicode (`\u1780-\u17ff`) names and descriptions; `Accept-Language: kh` matched `?lang=kh` identically (`True`).
- `POST /api/v1/public/tools/all?lang=kh`: **187/187** tools returned with Khmer Unicode names.

### Live Browser QA (`http://localhost:4000`, Desktop `1440x900` & Mobile `375x812`, Light & Dark, EN & KH)
- **Console errors:** `0` across all tested routes; no `5xx` responses.
- **`/categories` (EN & KH, Desktop & Mobile Dark):** PASS — all 14 category names rendered in Khmer after toggling `ខ្មែរ`; mobile `375x812` had `0` horizontal overflow (`365px` body width, `57px` single-row header) and clean dark-mode contrast. Minor UI notes: long category titles truncate with ellipsis, category cards omit descriptions, and tool count badges (`N tools`) remain English.
- **`/ocr-pdf`, `/pdf-password-strength-checker`, `/pdf-reader` (KH):** PASS — page titles, categories, and descriptions rendered in Khmer with 0 console errors; inner form/widget control labels remain English.
- **`/summarize-pdf`:** PASS — returned `HTTP 404` with localized Khmer 404 page.
- **`/tools` (KH):** Category filter functionality PASS (`Convert PDF` filtered 187 -> 19 tools), but `/tools` main UI strings (`All tools`, `All categories`, `Search tools`) and client-fetched tool cards remained in English (see Known Limitations).

---

## 4. Khmer OCR Verification (`khm`)

- Installed `tesseract-lang` 4.1.0 (`tesseract --list-langs` reports `eng`, `khm`).
- Added and ran `test_khmer_ocr_with_khm_lang` in `shadowtools-worker/tests/test_all_pdf_engines.py`:
  - Rendered Khmer text (`សួស្តី កម្ពុជា ២០២៦`) using `Khmer Sangam MN` at 250 DPI into a rasterized, text-layer-free scanned PDF.
  - Executed `ocr-to-txt` (`lang="khm"`) and verified Khmer Unicode (`\u1780-\u17ff`) extraction.
  - Executed `ocr-pdf` (`lang="khm"`) and verified valid `%PDF` output.

---

## 5. PDF Signature Verification Distinction

In `shadowtools-worker/app/tools/forms_signatures.py` (`verify-pdf-signature`):
- **Visual signatures:** `sign-pdf` and `signature-placement-tool` place visual text/image overlays on PDF pages.
- **Structural signature inspection:** `verify-pdf-signature` inspects AcroForm `/Sig` fields and `/ByteRange` / `/Contents` entries.
- **Cryptographic verification & CA trust-chain:** Explicitly returns `"cryptographically_verified": false` with `"note": "Structural signature inspection complete. Full CA trust-chain verification requires an external trusted root store."` — does **not** claim cryptographic trust-chain verification.

---

## 6. AI PDF Tools Status (25 Tools — Excluded)

All 25 `AI_PROVIDER` tools remain `ENGINE_UNAVAILABLE` in PostgreSQL and hidden from the public catalog (`GET /api/v1/public/tools/summarize-pdf` -> `404`, `POST /api/v1/public/jobs` -> `409`). The worker (`ai_pdf.py`) implements consent validation (`consent=true` required) and provider abstraction (`ollama` / `openai_compatible` / `disabled`) with environment-based credentials, returning `503` when disabled. No AI results were fabricated.

---

## 7. Security & Performance Verification

- **Malformed PDF (`compress-pdf` with non-PDF bytes):** Rejected with `HTTP 400`.
- **Encrypted PDF without password (`compress-pdf`):** Rejected with `HTTP 400`.
- **Invalid download token:** Rejected with `HTTP 404`.
- **Concurrent Processing (8 parallel `compress-pdf` jobs):** `8/8` completed cleanly.
- **Temporary File Cleanup:** `ls /tmp/shadowtools*` returned zero leftover files/directories after all 187+ jobs.

---

## 8. Remaining Limitations

1. **Frontend `/tools` & Inner Widget Localization:** While backend APIs return Khmer for all 14 categories and 187 tools, `ToolsExplorer` (`/tools`), footer links, tool count badges, inner tool-widget controls, and worker validation/processing messages still contain English strings.
2. **AI Tools (25):** Require external provider configuration (`AI_PROVIDER=ollama` or `openai_compatible` + credentials) before enabling.
3. **Cryptographic Signature Trust-Chain:** Only structural `/ByteRange` and AcroForm `/Sig` inspection is implemented; full PKCS#7 / X.509 CA trust-store validation is not yet wired.
4. **In-Memory Client-Side Engine Execution:** The 5 `CLIENT_SIDE` tools were verified via HTTP 200 SSR + API detail `200` + Vitest unit tests (`49/49`) + live browser page rendering; automated headless file-drop execution inside the browser canvas was not scripted.

---

## 9. Complete 187 READY Tool Live Verification Matrix

| # | Slug | Category | Engine | Frontend | Job / Detail | Output Inspection | Result |
|---|---|---|---|---|---|---|---|
| 1 | `pdf-digital-signature-inspector` | PDF Information & Validation | SERVER_PYTHON | HTTP 200 | COMPLETED | JSON(263B) | PASS |
| 2 | `pdf-encryption-inspector` | PDF Information & Validation | SERVER_PYTHON | HTTP 200 | COMPLETED | JSON(70B) | PASS |
| 3 | `pdfa-compliance-checker` | PDF Information & Validation | SERVER_PYTHON | HTTP 200 | COMPLETED | JSON(53B) | PASS |
| 4 | `pdf-structure-analyzer` | PDF Information & Validation | SERVER_PYTHON | HTTP 200 | COMPLETED | JSON(175B) | PASS |
| 5 | `pdf-font-inspector` | PDF Information & Validation | SERVER_PYTHON | HTTP 200 | COMPLETED | JSON(169B) | PASS |
| 6 | `pdf-page-size-checker` | PDF Information & Validation | SERVER_PYTHON | HTTP 200 | COMPLETED | JSON(279B) | PASS |
| 7 | `pdf-compatibility-checker` | PDF Information & Validation | SERVER_PYTHON | HTTP 200 | COMPLETED | JSON(410B) | PASS |
| 8 | `pdf-version-checker` | PDF Information & Validation | SERVER_PYTHON | HTTP 200 | COMPLETED | JSON(175B) | PASS |
| 9 | `pdf-metadata-editor` | PDF Information & Validation | SERVER_PYTHON | HTTP 200 | COMPLETED | PDF(2p,6801B) | PASS |
| 10 | `compare-pdf-page-images` | PDF Comparison | SERVER_PYTHON | HTTP 200 | COMPLETED | PDF(2p,32540B) | PASS |
| 11 | `visual-pdf-comparison` | PDF Comparison | SERVER_PYTHON | HTTP 200 | COMPLETED | PDF(2p,32540B) | PASS |
| 12 | `detect-document-changes` | PDF Comparison | SERVER_PYTHON | HTTP 200 | COMPLETED | JSON(155B) | PASS |
| 13 | `pdf-file-size-analyzer` | Advanced PDF Tools | SERVER_PYTHON | HTTP 200 | COMPLETED | JSON(175B) | PASS |
| 14 | `pdf-page-count-analyzer` | Advanced PDF Tools | SERVER_PYTHON | HTTP 200 | COMPLETED | JSON(175B) | PASS |
| 15 | `pdf-font-analyzer` | Advanced PDF Tools | SERVER_PYTHON | HTTP 200 | COMPLETED | JSON(169B) | PASS |
| 16 | `pdf-page-dimension-analyzer` | Advanced PDF Tools | SERVER_PYTHON | HTTP 200 | COMPLETED | JSON(279B) | PASS |
| 17 | `qr-code-generator-for-pdf` | Advanced PDF Tools | SERVER_PYTHON | HTTP 200 | COMPLETED | PDF(2p,11174B) | PASS |
| 18 | `add-margins-to-pdf` | Advanced PDF Tools | SERVER_PYTHON | HTTP 200 | COMPLETED | PDF(2p,5099B) | PASS |
| 19 | `add-bleed-to-pdf` | Advanced PDF Tools | SERVER_PYTHON | HTTP 200 | COMPLETED | PDF(2p,5095B) | PASS |
| 20 | `pdf-print-ready-converter` | Advanced PDF Tools | SERVER_PYTHON | HTTP 200 | COMPLETED | PDF(2p,7717B) | PASS |
| 21 | `split-pdf-by-text` | Organize PDF | SERVER_PYTHON | HTTP 200 | COMPLETED | ZIP/Office/EPUB(4689B) | PASS |
| 22 | `split-pdf-by-bookmarks` | Organize PDF | SERVER_PYTHON | HTTP 200 | COMPLETED | ZIP/Office/EPUB(4176B) | PASS |
| 23 | `split-pdf-by-page-count` | Organize PDF | SERVER_PYTHON | HTTP 200 | COMPLETED | PDF(2p,5886B) | PASS |
| 24 | `split-pdf-by-file-size` | Organize PDF | SERVER_PYTHON | HTTP 200 | COMPLETED | PDF(2p,5886B) | PASS |
| 25 | `pdf-imposition-tool` | Advanced PDF Tools | SERVER_PYTHON | HTTP 200 | COMPLETED | PDF(1p,4959B) | PASS |
| 26 | `n-up-pdf` | Advanced PDF Tools | SERVER_PYTHON | HTTP 200 | COMPLETED | PDF(1p,4959B) | PASS |
| 27 | `pdf-booklet-maker` | Advanced PDF Tools | SERVER_PYTHON | HTTP 200 | COMPLETED | PDF(2p,5139B) | PASS |
| 28 | `pdf-portfolio-creator` | Advanced PDF Tools | SERVER_PYTHON | HTTP 200 | COMPLETED | PDF(1p,10221B) | PASS |
| 29 | `pdfa-validator` | Advanced PDF Tools | SERVER_PYTHON | HTTP 200 | COMPLETED | JSON(53B) | PASS |
| 30 | `pdfa-converter` | Advanced PDF Tools | SERVER_PYTHON | HTTP 200 | COMPLETED | PDF(2p,7717B) | PASS |
| 31 | `pdf-page-thumbnail-viewer` | PDF Productivity | CLIENT_SIDE | HTTP 200 | CLIENT_SIDE_VERIFIED | SSR 200 + API detail 200 | PASS |
| 32 | `pdf-presentation-mode` | PDF Productivity | CLIENT_SIDE | HTTP 200 | CLIENT_SIDE_VERIFIED | SSR 200 + API detail 200 | PASS |
| 33 | `pdf-reading-mode` | PDF Productivity | CLIENT_SIDE | HTTP 200 | CLIENT_SIDE_VERIFIED | SSR 200 + API detail 200 | PASS |
| 34 | `pdf-document-outline` | PDF Productivity | SERVER_PYTHON | HTTP 200 | COMPLETED | JSON(112B) | PASS |
| 35 | `pdf-table-of-contents-generator` | PDF Productivity | SERVER_PYTHON | HTTP 200 | COMPLETED | PDF(3p,7153B) | PASS |
| 36 | `pdf-bookmark-manager` | PDF Productivity | SERVER_PYTHON | HTTP 200 | COMPLETED | PDF(2p,6621B) | PASS |
| 37 | `find-and-replace-pdf-text` | PDF Productivity | SERVER_PYTHON | HTTP 200 | COMPLETED | PDF(2p,5563B) | PASS |
| 38 | `search-and-highlight-pdf` | PDF Productivity | SERVER_PYTHON | HTTP 200 | COMPLETED | PDF(2p,7245B) | PASS |
| 39 | `pdf-full-text-search` | PDF Productivity | SERVER_PYTHON | HTTP 200 | COMPLETED | JSON(110B) | PASS |
| 40 | `pdf-reader` | PDF Productivity | CLIENT_SIDE | HTTP 200 | CLIENT_SIDE_VERIFIED | SSR 200 + API detail 200 | PASS |
| 41 | `compare-pdf-metadata` | PDF Comparison | SERVER_PYTHON | HTTP 200 | COMPLETED | JSON(107B) | PASS |
| 42 | `compare-pdf-text` | PDF Comparison | SERVER_PYTHON | HTTP 200 | COMPLETED | JSON(155B) | PASS |
| 43 | `extract-pdf-key-value-pairs` | Extract PDF Data | SERVER_PYTHON | HTTP 200 | COMPLETED | JSON(169B) | PASS |
| 44 | `extract-pdf-structured-data` | Extract PDF Data | SERVER_PYTHON | HTTP 200 | COMPLETED | JSON(655B) | PASS |
| 45 | `extract-pdf-colors` | Extract PDF Data | SERVER_PYTHON | HTTP 200 | COMPLETED | JSON(246B) | PASS |
| 46 | `extract-pdf-page-dimensions` | Extract PDF Data | SERVER_PYTHON | HTTP 200 | COMPLETED | JSON(279B) | PASS |
| 47 | `extract-pdf-fonts` | Extract PDF Data | SERVER_PYTHON | HTTP 200 | COMPLETED | JSON(169B) | PASS |
| 48 | `extract-pdf-form-data` | Extract PDF Data | SERVER_PYTHON | HTTP 200 | COMPLETED | JSON(411B) | PASS |
| 49 | `extract-pdf-bookmarks` | Extract PDF Data | SERVER_PYTHON | HTTP 200 | COMPLETED | JSON(112B) | PASS |
| 50 | `extract-pdf-attachments` | Extract PDF Data | SERVER_PYTHON | HTTP 200 | COMPLETED | ZIP/Office/EPUB(142B) | PASS |
| 51 | `extract-pdf-annotations` | Extract PDF Data | SERVER_PYTHON | HTTP 200 | COMPLETED | JSON(142B) | PASS |
| 52 | `extract-pdf-links` | Extract PDF Data | SERVER_PYTHON | HTTP 200 | COMPLETED | JSON(125B) | PASS |
| 53 | `extract-pdf-tables` | Extract PDF Data | SERVER_PYTHON | HTTP 200 | COMPLETED | JSON(203B) | PASS |
| 54 | `extract-pdf-images` | Extract PDF Data | SERVER_PYTHON | HTTP 200 | COMPLETED | PNG(178B) | PASS |
| 55 | `extract-pdf-text` | Extract PDF Data | SERVER_PYTHON | HTTP 200 | COMPLETED | JSON(439B) | PASS |
| 56 | `verify-document-signature-integrity` | PDF Signatures | SERVER_PYTHON | HTTP 200 | COMPLETED | JSON(263B) | PASS |
| 57 | `signature-placement-tool` | PDF Signatures | SERVER_PYTHON | HTTP 200 | COMPLETED | PDF(2p,40161B) | PASS |
| 58 | `add-multiple-signature-fields` | PDF Signatures | SERVER_PYTHON | HTTP 200 | COMPLETED | PDF(2p,40857B) | PASS |
| 59 | `validate-digital-certificate` | PDF Signatures | SERVER_PYTHON | HTTP 200 | COMPLETED | JSON(263B) | PASS |
| 60 | `add-digital-certificate` | PDF Signatures | SERVER_PYTHON | HTTP 200 | COMPLETED | PDF(2p,40169B) | PASS |
| 61 | `verify-pdf-signature` | PDF Signatures | SERVER_PYTHON | HTTP 200 | COMPLETED | JSON(263B) | PASS |
| 62 | `request-electronic-signature` | PDF Signatures | SERVER_PYTHON | HTTP 200 | COMPLETED | PDF(2p,40169B) | PASS |
| 63 | `validate-pdf-form-fields` | PDF Forms | SERVER_PYTHON | HTTP 200 | COMPLETED | JSON(78B) | PASS |
| 64 | `pdf-form-templates` | PDF Forms | SERVER_PYTHON | HTTP 200 | COMPLETED | PDF(1p,4374B) | PASS |
| 65 | `flatten-pdf-forms` | PDF Forms | SERVER_PYTHON | HTTP 200 | COMPLETED | PDF(1p,1570B) | PASS |
| 66 | `import-pdf-form-data` | PDF Forms | SERVER_PYTHON | HTTP 200 | COMPLETED | PDF(1p,2004B) | PASS |
| 67 | `auto-fill-pdf-forms` | PDF Forms | SERVER_PYTHON | HTTP 200 | COMPLETED | PDF(1p,2004B) | PASS |
| 68 | `pdf-form-builder` | PDF Forms | SERVER_PYTHON | HTTP 200 | COMPLETED | PDF(1p,2158B) | PASS |
| 69 | `edit-pdf-form-fields` | PDF Forms | SERVER_PYTHON | HTTP 200 | COMPLETED | PDF(1p,2000B) | PASS |
| 70 | `extract-pdf-form-fields` | PDF Forms | SERVER_PYTHON | HTTP 200 | COMPLETED | JSON(411B) | PASS |
| 71 | `fill-pdf-forms` | PDF Forms | SERVER_PYTHON | HTTP 200 | COMPLETED | PDF(1p,2004B) | PASS |
| 72 | `create-pdf-forms` | PDF Forms | SERVER_PYTHON | HTTP 200 | COMPLETED | PDF(1p,2158B) | PASS |
| 73 | `ocr-passport` | OCR & Scanning | SERVER_PYTHON | HTTP 200 | COMPLETED | JSON(184B) | PASS |
| 74 | `ocr-id-card` | OCR & Scanning | SERVER_PYTHON | HTTP 200 | COMPLETED | JSON(183B) | PASS |
| 75 | `ocr-invoice` | OCR & Scanning | SERVER_PYTHON | HTTP 200 | COMPLETED | JSON(183B) | PASS |
| 76 | `ocr-receipt` | OCR & Scanning | SERVER_PYTHON | HTTP 200 | COMPLETED | JSON(183B) | PASS |
| 77 | `ocr-handwriting` | OCR & Scanning | SERVER_PYTHON | HTTP 200 | COMPLETED | JSON(99B) | PASS |
| 78 | `ocr-to-json` | OCR & Scanning | SERVER_PYTHON | HTTP 200 | COMPLETED | JSON(113B) | PASS |
| 79 | `ocr-to-csv` | OCR & Scanning | SERVER_PYTHON | HTTP 200 | COMPLETED | TEXT/DATA(64B,text/csv;charset=utf-8) | PASS |
| 80 | `ocr-to-txt` | OCR & Scanning | SERVER_PYTHON | HTTP 200 | COMPLETED | TEXT/DATA(44B,text/plain;charset=utf-8) | PASS |
| 81 | `ocr-to-excel` | OCR & Scanning | SERVER_PYTHON | HTTP 200 | COMPLETED | ZIP/Office/EPUB(4894B) | PASS |
| 82 | `ocr-to-word` | OCR & Scanning | SERVER_PYTHON | HTTP 200 | COMPLETED | ZIP/Office/EPUB(36647B) | PASS |
| 83 | `ocr-selected-region` | OCR & Scanning | SERVER_PYTHON | HTTP 200 | COMPLETED | JSON(74B) | PASS |
| 84 | `ocr-selected-pages` | OCR & Scanning | SERVER_PYTHON | HTTP 200 | COMPLETED | PDF(1p,79560B) | PASS |
| 85 | `enhance-scanned-pdf` | OCR & Scanning | SERVER_PYTHON | HTTP 200 | COMPLETED | PDF(1p,53269B) | PASS |
| 86 | `remove-scan-noise` | OCR & Scanning | SERVER_PYTHON | HTTP 200 | COMPLETED | PDF(1p,65829B) | PASS |
| 87 | `deskew-scanned-pdf` | OCR & Scanning | SERVER_PYTHON | HTTP 200 | COMPLETED | PDF(1p,52800B) | PASS |
| 88 | `auto-rotate-scanned-pages` | OCR & Scanning | SERVER_PYTHON | HTTP 200 | COMPLETED | PDF(1p,19358B) | PASS |
| 89 | `detect-pdf-document-language` | OCR & Scanning | SERVER_PYTHON | HTTP 200 | COMPLETED | JSON(86B) | PASS |
| 90 | `scan-to-pdf` | OCR & Scanning | SERVER_PYTHON | HTTP 200 | COMPLETED | PDF(1p,4718B) | PASS |
| 91 | `ocr-pdf` | OCR & Scanning | SERVER_PYTHON | HTTP 200 | COMPLETED | PDF(1p,30616B) | PASS |
| 92 | `remove-embedded-fonts` | Compress & Optimize | SERVER_PYTHON | HTTP 200 | COMPLETED | PDF(2p,7309B) | PASS |
| 93 | `remove-pdf-metadata` | Compress & Optimize | SERVER_PYTHON | HTTP 200 | COMPLETED | PDF(2p,6626B) | PASS |
| 94 | `convert-pdf-to-black-and-white` | Compress & Optimize | SERVER_PYTHON | HTTP 200 | COMPLETED | PDF(2p,7468B) | PASS |
| 95 | `convert-pdf-to-grayscale` | Compress & Optimize | SERVER_PYTHON | HTTP 200 | COMPLETED | PDF(2p,22352B) | PASS |
| 96 | `remove-embedded-images` | Compress & Optimize | SERVER_PYTHON | HTTP 200 | COMPLETED | PDF(2p,7071B) | PASS |
| 97 | `remove-duplicate-pdf-objects` | Compress & Optimize | SERVER_PYTHON | HTTP 200 | COMPLETED | PDF(2p,5272B) | PASS |
| 98 | `repair-pdf` | Compress & Optimize | SERVER_PYTHON | HTTP 200 | COMPLETED | PDF(2p,5272B) | PASS |
| 99 | `linearize-pdf` | Compress & Optimize | SERVER_PYTHON | HTTP 200 | COMPLETED | PDF(2p,7407B) | PASS |
| 100 | `flatten-pdf` | Compress & Optimize | SERVER_PYTHON | HTTP 200 | COMPLETED | PDF(2p,6479B) | PASS |
| 101 | `verify-pdf-integrity` | PDF Security | SERVER_PYTHON | HTTP 200 | COMPLETED | JSON(410B) | PASS |
| 102 | `pdf-password-strength-checker` | PDF Security | CLIENT_SIDE | HTTP 200 | CLIENT_SIDE_VERIFIED | SSR 200 + API detail 200 | PASS |
| 103 | `remove-hidden-information` | PDF Security | SERVER_PYTHON | HTTP 200 | COMPLETED | PDF(2p,4204B) | PASS |
| 104 | `permanently-remove-sensitive-information` | PDF Security | SERVER_PYTHON | HTTP 200 | COMPLETED | PDF(2p,5331B) | PASS |
| 105 | `redact-pdf` | PDF Security | SERVER_PYTHON | HTTP 200 | COMPLETED | PDF(2p,5331B) | PASS |
| 106 | `set-pdf-permissions` | PDF Security | SERVER_PYTHON | HTTP 200 | COMPLETED | PDF(2p,8257B) | PASS |
| 107 | `add-stamps-to-pdf` | Edit PDF | SERVER_PYTHON | HTTP 200 | COMPLETED | PDF(2p,6994B) | PASS |
| 108 | `edit-pdf-metadata` | Edit PDF | SERVER_PYTHON | HTTP 200 | COMPLETED | PDF(2p,6801B) | PASS |
| 109 | `add-links-to-pdf` | Edit PDF | SERVER_PYTHON | HTTP 200 | COMPLETED | PDF(2p,6776B) | PASS |
| 110 | `change-pdf-background-color` | Edit PDF | SERVER_PYTHON | HTTP 200 | COMPLETED | PDF(2p,6934B) | PASS |
| 111 | `add-pdf-background` | Edit PDF | SERVER_PYTHON | HTTP 200 | COMPLETED | PDF(2p,11091B) | PASS |
| 112 | `remove-watermark` | Edit PDF | SERVER_PYTHON | HTTP 200 | COMPLETED | PDF(2p,6626B) | PASS |
| 113 | `add-sticky-notes` | Edit PDF | SERVER_PYTHON | HTTP 200 | COMPLETED | PDF(2p,7157B) | PASS |
| 114 | `add-comments-to-pdf` | Edit PDF | SERVER_PYTHON | HTTP 200 | COMPLETED | PDF(2p,7157B) | PASS |
| 115 | `strikethrough-pdf-text` | Edit PDF | SERVER_PYTHON | HTTP 200 | COMPLETED | PDF(2p,7135B) | PASS |
| 116 | `underline-pdf-text` | Edit PDF | SERVER_PYTHON | HTTP 200 | COMPLETED | PDF(2p,7135B) | PASS |
| 117 | `highlight-pdf` | Edit PDF | SERVER_PYTHON | HTTP 200 | COMPLETED | PDF(2p,7245B) | PASS |
| 118 | `draw-on-pdf` | Edit PDF | SERVER_PYTHON | HTTP 200 | COMPLETED | PDF(2p,6797B) | PASS |
| 119 | `add-shapes-to-pdf` | Edit PDF | SERVER_PYTHON | HTTP 200 | COMPLETED | PDF(2p,6794B) | PASS |
| 120 | `add-images-to-pdf` | Edit PDF | SERVER_PYTHON | HTTP 200 | COMPLETED | PDF(2p,10921B) | PASS |
| 121 | `add-text-to-pdf` | Edit PDF | SERVER_PYTHON | HTTP 200 | COMPLETED | PDF(2p,6807B) | PASS |
| 122 | `edit-pdf-text` | Edit PDF | SERVER_PYTHON | HTTP 200 | COMPLETED | PDF(2p,5563B) | PASS |
| 123 | `interleave-pdf-pages` | Organize PDF | SERVER_PYTHON | HTTP 200 | COMPLETED | PDF(4p,11127B) | PASS |
| 124 | `remove-blank-pages` | Organize PDF | SERVER_PYTHON | HTTP 200 | COMPLETED | PDF(1p,827B) | PASS |
| 125 | `add-headers-and-footers` | Organize PDF | SERVER_PYTHON | HTTP 200 | COMPLETED | PDF(2p,6983B) | PASS |
| 126 | `change-pdf-page-size` | Organize PDF | SERVER_PYTHON | HTTP 200 | COMPLETED | PDF(2p,5137B) | PASS |
| 127 | `resize-pdf-pages` | Organize PDF | SERVER_PYTHON | HTTP 200 | COMPLETED | PDF(2p,5137B) | PASS |
| 128 | `crop-pdf` | Organize PDF | SERVER_PYTHON | HTTP 200 | COMPLETED | PDF(2p,6692B) | PASS |
| 129 | `sort-pdf-pages` | Organize PDF | SERVER_PYTHON | HTTP 200 | COMPLETED | PDF(2p,5885B) | PASS |
| 130 | `reverse-pdf-pages` | Organize PDF | SERVER_PYTHON | HTTP 200 | COMPLETED | PDF(2p,15318B) | PASS |
| 131 | `duplicate-pdf-pages` | Organize PDF | SERVER_PYTHON | HTTP 200 | COMPLETED | PDF(3p,10784B) | PASS |
| 132 | `add-blank-pages` | Organize PDF | SERVER_PYTHON | HTTP 200 | COMPLETED | PDF(3p,6788B) | PASS |
| 133 | `organize-pdf-pages` | Organize PDF | SERVER_PYTHON | HTTP 200 | COMPLETED | PDF(2p,5886B) | PASS |
| 134 | `odp-to-pdf` | Convert to PDF | SERVER_PYTHON | HTTP 200 | COMPLETED | PDF(1p,12010B) | PASS |
| 135 | `ods-to-pdf` | Convert to PDF | SERVER_PYTHON | HTTP 200 | COMPLETED | PDF(1p,13565B) | PASS |
| 136 | `odt-to-pdf` | Convert to PDF | SERVER_PYTHON | HTTP 200 | COMPLETED | PDF(1p,10246B) | PASS |
| 137 | `rtf-to-pdf` | Convert to PDF | SERVER_PYTHON | HTTP 200 | COMPLETED | PDF(1p,11259B) | PASS |
| 138 | `epub-to-pdf` | Convert to PDF | SERVER_PYTHON | HTTP 200 | COMPLETED | PDF(1p,121819B) | PASS |
| 139 | `markdown-to-pdf` | Convert to PDF | SERVER_PYTHON | HTTP 200 | COMPLETED | PDF(1p,121940B) | PASS |
| 140 | `csv-to-pdf` | Convert to PDF | SERVER_PYTHON | HTTP 200 | COMPLETED | PDF(1p,1584B) | PASS |
| 141 | `svg-to-pdf` | Convert to PDF | SERVER_PYTHON | HTTP 200 | COMPLETED | PDF(1p,1049B) | PASS |
| 142 | `heic-to-pdf` | Convert to PDF | SERVER_PYTHON | HTTP 200 | COMPLETED | PDF(1p,7982B) | PASS |
| 143 | `gif-to-pdf` | Convert to PDF | SERVER_PYTHON | HTTP 200 | COMPLETED | PDF(1p,7982B) | PASS |
| 144 | `bmp-to-pdf` | Convert to PDF | SERVER_PYTHON | HTTP 200 | COMPLETED | PDF(1p,7982B) | PASS |
| 145 | `tiff-to-pdf` | Convert to PDF | SERVER_PYTHON | HTTP 200 | COMPLETED | PDF(1p,7982B) | PASS |
| 146 | `webp-to-pdf` | Convert to PDF | SERVER_PYTHON | HTTP 200 | COMPLETED | PDF(1p,8136B) | PASS |
| 147 | `png-to-pdf` | Convert to PDF | SERVER_PYTHON | HTTP 200 | COMPLETED | PDF(1p,7416B) | PASS |
| 148 | `pdf-to-gif` | Convert PDF | SERVER_PYTHON | HTTP 200 | COMPLETED | ZIP/Office/EPUB(27120B) | PASS |
| 149 | `pdf-to-bmp` | Convert PDF | SERVER_PYTHON | HTTP 200 | COMPLETED | ZIP/Office/EPUB(38296B) | PASS |
| 150 | `pdf-to-pdfa` | Convert PDF | SERVER_PYTHON | HTTP 200 | COMPLETED | PDF(2p,7717B) | PASS |
| 151 | `pdf-to-xml` | Convert PDF | SERVER_PYTHON | HTTP 200 | COMPLETED | TEXT/DATA(344B,application/xml) | PASS |
| 152 | `pdf-to-json` | Convert PDF | SERVER_PYTHON | HTTP 200 | COMPLETED | JSON(654B) | PASS |
| 153 | `pdf-to-rtf` | Convert PDF | SERVER_PYTHON | HTTP 200 | COMPLETED | RTF(168B) | PASS |
| 154 | `pdf-to-epub` | Convert PDF | SERVER_PYTHON | HTTP 200 | COMPLETED | ZIP/Office/EPUB(4086B) | PASS |
| 155 | `pdf-to-markdown` | Convert PDF | SERVER_PYTHON | HTTP 200 | COMPLETED | TEXT/DATA(199B,text/markdown;charset=utf-8) | PASS |
| 156 | `pdf-to-csv` | Convert PDF | SERVER_PYTHON | HTTP 200 | COMPLETED | TEXT/DATA(22B,text/csv;charset=utf-8) | PASS |
| 157 | `pdf-to-txt` | Convert PDF | SERVER_PYTHON | HTTP 200 | COMPLETED | TEXT/DATA(105B,text/plain;charset=utf-8) | PASS |
| 158 | `pdf-to-html` | Convert PDF | SERVER_PYTHON | HTTP 200 | COMPLETED | TEXT/DATA(2139B,text/html;charset=utf-8) | PASS |
| 159 | `pdf-to-svg` | Convert PDF | SERVER_PYTHON | HTTP 200 | COMPLETED | ZIP/Office/EPUB(1712B) | PASS |
| 160 | `pdf-to-tiff` | Convert PDF | SERVER_PYTHON | HTTP 200 | COMPLETED | TIFF(45056B) | PASS |
| 161 | `pdf-to-webp` | Convert PDF | SERVER_PYTHON | HTTP 200 | COMPLETED | ZIP/Office/EPUB(12684B) | PASS |
| 162 | `pdf-to-png` | Convert PDF | SERVER_PYTHON | HTTP 200 | COMPLETED | ZIP/Office/EPUB(19700B) | PASS |
| 163 | `pdf-comparison` | PDF Comparison | SERVER_PYTHON | HTTP 200 | COMPLETED | JSON(155B) | PASS |
| 164 | `pdf-metadata-viewer` | PDF Information & Validation | SERVER_PYTHON | HTTP 200 | COMPLETED | JSON(455B) | PASS |
| 165 | `text-to-pdf` | Convert to PDF | SERVER_PYTHON | HTTP 200 | COMPLETED | PDF(1p,44179B) | PASS |
| 166 | `html-to-pdf` | Convert to PDF | SERVER_PYTHON | HTTP 200 | COMPLETED | PDF(1p,121913B) | PASS |
| 167 | `rearrange-pdf-pages` | Organize PDF | SERVER_PYTHON | HTTP 200 | COMPLETED | PDF(2p,15318B) | PASS |
| 168 | `delete-pdf-pages` | Organize PDF | SERVER_PYTHON | HTTP 200 | COMPLETED | PDF(1p,846B) | PASS |
| 169 | `extract-pdf-pages` | Organize PDF | SERVER_PYTHON | HTTP 200 | COMPLETED | PDF(1p,14894B) | PASS |
| 170 | `add-page-numbers` | Organize PDF | SERVER_PYTHON | HTTP 200 | COMPLETED | PDF(2p,6962B) | PASS |
| 171 | `watermark-pdf` | Edit PDF | SERVER_PYTHON | HTTP 200 | COMPLETED | PDF(2p,7192B) | PASS |
| 172 | `sign-pdf` | PDF Signatures | SERVER_PYTHON | HTTP 200 | COMPLETED | PDF(2p,7097B) | PASS |
| 173 | `edit-pdf` | Edit PDF | SERVER_PYTHON | HTTP 200 | COMPLETED | PDF(2p,59192B) | PASS |
| 174 | `protect-pdf` | PDF Security | SERVER_PYTHON | HTTP 200 | COMPLETED | PDF(2p,17698B) | PASS |
| 175 | `unlock-pdf` | PDF Security | SERVER_PYTHON | HTTP 200 | COMPLETED | PDF(1p,841B) | PASS |
| 176 | `rotate-pdf` | Organize PDF | SERVER_PYTHON | HTTP 200 | COMPLETED | PDF(2p,15320B) | PASS |
| 177 | `compress-pdf` | Compress & Optimize | SERVER_PYTHON | HTTP 200 | COMPLETED | PDF(2p,5167B) | PASS |
| 178 | `split-pdf` | Organize PDF | SERVER_PYTHON | HTTP 200 | COMPLETED | PDF(1p,14894B) | PASS |
| 179 | `merge-pdf` | Organize PDF | SERVER_PYTHON | HTTP 200 | COMPLETED | PDF(4p,30777B) | PASS |
| 180 | `jpg-to-pdf` | Convert to PDF | SERVER_PYTHON | HTTP 200 | COMPLETED | PDF(1p,7311B) | PASS |
| 181 | `pdf-to-jpg` | Convert PDF | SERVER_PYTHON | HTTP 200 | COMPLETED | ZIP/Office/EPUB(22550B) | PASS |
| 182 | `powerpoint-to-pdf` | Convert to PDF | SERVER_PYTHON | HTTP 200 | COMPLETED | PDF(1p,12010B) | PASS |
| 183 | `pdf-to-powerpoint` | Convert PDF | SERVER_PYTHON | HTTP 200 | COMPLETED | ZIP/Office/EPUB(59867B) | PASS |
| 184 | `excel-to-pdf` | Convert to PDF | SERVER_PYTHON | HTTP 200 | COMPLETED | PDF(1p,13565B) | PASS |
| 185 | `pdf-to-excel` | Convert PDF | SERVER_PYTHON | HTTP 200 | COMPLETED | ZIP/Office/EPUB(4866B) | PASS |
| 186 | `word-to-pdf` | Convert to PDF | SERVER_PYTHON | HTTP 200 | COMPLETED | PDF(1p,10246B) | PASS |
| 187 | `pdf-to-word` | Convert PDF | SERVER_PYTHON | HTTP 200 | COMPLETED | ZIP/Office/EPUB(37877B) | PASS |
