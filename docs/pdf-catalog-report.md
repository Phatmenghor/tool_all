# ShadowTools PDF Platform — Catalog Validation & Reconciliation Report

**Source of truth audited:** `ANTIGRAVITY_PDF_PLATFORM_PROMPT.md` (§3–§4), `catalog/categories.json`, `catalog/tools.json`, `shadowtools-worker/app/tools/__init__.py`

---

## 1. Executive Summary

| Metric | Count | Notes |
|---|---:|---|
| Master Catalog named entries (§4) | **243** | Sequential `1..243`, verified 100% present |
| Global slug collisions with existing 285 non-PDF tools | **0** | Verified against `catalog/tools.json` |
| Duplicate slugs inside the 243 entries | **0** | Every generated kebab-case slug is unique |
| Existing PDF tools in `catalog/tools.json` | **25** | `pdf_001`–`pdf_025` (`22` IMPLEMENTED, `3` BLOCKED on LibreOffice) |
| Platform features (not processing tools) | **11** | Group 13 (#201–#204) + Group 16 (#237–#243) |
| Batch-mode entries (mode of underlying tools) | **12** | Group 14 (#205–#216) |
| Consolidated duplicate / option entries (`merged_into`) | **22** | Kept in DB as `ARCHIVED` with `merged_into_id` |
| **Final unique user-facing PDF tools** | **198** | `243 - 11 - 12 - 22 = 198` |

### Current Implementation & Engine Readiness (of the 198 unique tools)
- **READY / Working today in `shadowtools-worker`:** **22** tools (verified in `app/tools/__init__.py` AND each proven by real-file `pytest` tests in `tests/test_convert_info.py`, `tests/test_page_tools.py`, `tests/test_security_stamp_edit.py`: `sign-pdf` tested with text & image signatures, `edit-pdf` tested with text/redact/highlight/box/circle, `pdf-comparison` tested with identical/different/page-count-mismatch PDFs)
- **ENGINE_UNAVAILABLE (LibreOffice not installed in local macOS worker):** **3** tools (`word-to-pdf`, `excel-to-pdf`, `powerpoint-to-pdf`)
- **PLANNED (no engine yet):** **173** tools (`198 - 22 - 3 = 173`)

---

## 2. Structural Decisions (Reconciliation with §0 & §2)

1. **16 Groups modeled as child categories under `cat_pdf`:**
   - Top-level `tool_categories` keeps the existing 15 categories (`cat_pdf` = `PDF Tools`).
   - The 16 PDF groups (`01 Convert PDF` … `16 Automation & API`) are stored in `tool_categories` with `parent_id = cat_pdf.id` and `level = 1`.
   - Public `/categories` lists top-level categories; `/tools?category=pdf-tools&group={group-slug}` filters by child group.
   - Tool canonical URLs remain `/{tool-slug}` (e.g. `/merge-pdf`), with `/tools/{category}/{tool-slug}` also supported; group slugs never appear in tool URLs.
2. **Two-axis lifecycle model:**
   - **Implementation status (`ToolStatus`):** `PLANNED`, `CONFIGURATION_INCOMPLETE`, `ENGINE_UNAVAILABLE`, `READY` (mapped cleanly from existing `IMPLEMENTED` -> `READY` and `BLOCKED` -> `ENGINE_UNAVAILABLE`).
   - **Visibility flags:** `enabled`, `published`, `archived`, plus `merged_into_id` for consolidated entries.
   - **Publicly usable rule:** `status == READY && enabled && published && !archived && category.status != DISABLED && worker.availableTools[slug] == true`.
3. **Consolidated entries & alias resolution:**
   - Consolidated entries remain in `tool_definitions` with `archived = true` and `merged_into_id` pointing to the canonical target tool (never silently deleted).
   - No `redirect()` routes are created; old consolidated slugs return `404` publicly (or resolve to canonical target only if explicitly requested).

---

## 3. Reconciliation of Existing 25 PDF Tools (`pdf_001`–`pdf_025`)

All 25 existing codes (`pdf_001`–`pdf_025`) and canonical slugs are preserved:

| Code | Canonical Slug (Kept) | Master Entry (# & Name) | Current Worker State | Target State (§2.3) |
|---|---|---|---|---|
| `pdf_001` | `pdf-to-word` | #1 PDF to Word | Available | `READY` |
| `pdf_002` | `word-to-pdf` | #21 Word to PDF | Missing LibreOffice | `ENGINE_UNAVAILABLE` |
| `pdf_003` | `pdf-to-excel` | #2 PDF to Excel | Available | `READY` |
| `pdf_004` | `excel-to-pdf` | #22 Excel to PDF | Missing LibreOffice | `ENGINE_UNAVAILABLE` |
| `pdf_005` | `pdf-to-powerpoint` | #3 PDF to PowerPoint | Available | `READY` |
| `pdf_006` | `powerpoint-to-pdf` | #23 PowerPoint to PDF | Missing LibreOffice | `ENGINE_UNAVAILABLE` |
| `pdf_007` | `pdf-to-jpg` | #4 PDF to JPG | Available | `READY` |
| `pdf_008` | `jpg-to-pdf` | #24 JPG to PDF | Available | `READY` |
| `pdf_009` | `merge-pdf` | #41 Merge PDF | Available | `READY` |
| `pdf_010` | `split-pdf` | #42 Split PDF | Available | `READY` |
| `pdf_011` | `compress-pdf` | #91 Compress PDF | Available | `READY` |
| `pdf_012` | `rotate-pdf` | #47 Rotate PDF | Available | `READY` |
| `pdf_013` | `unlock-pdf` | #78 Unlock PDF | Available | `READY` |
| `pdf_014` | `protect-pdf` | #77 Protect PDF with Password | Available | `READY` |
| `pdf_015` | `edit-pdf` | #59 Edit PDF | Available | `READY` |
| `pdf_016` | `sign-pdf` | #163 Sign PDF | Available | `READY` |
| `pdf_017` | `watermark-pdf` | #70 Add Watermark | Available | `READY` |
| `pdf_018` | `add-page-numbers` | #55 Add Page Numbers | Available | `READY` |
| `pdf_019` | `extract-pdf-pages` | #45 Extract PDF Pages | Available | `READY` |
| `pdf_020` | `delete-pdf-pages` | #44 Remove PDF Pages | Available | `READY` |
| `pdf_021` | `rearrange-pdf-pages` | #46 Rearrange PDF Pages | Available | `READY` |
| `pdf_022` | `html-to-pdf` | #32 HTML to PDF | Available | `READY` |
| `pdf_023` | `text-to-pdf` | #33 TXT to PDF | Available | `READY` |
| `pdf_024` | `pdf-metadata-viewer` | #234 PDF Metadata Viewer | Available | `READY` |
| `pdf_025` | `pdf-comparison` | #186 Compare PDF Documents | Available | `READY` |

---

## 4. Consolidated Duplicates & Option Entries (`22` entries -> `ARCHIVED` + `merged_into_id`)

| # | Master Catalog Name | Consolidation Target | Reason |
|---|---|---|---|
| #18 | PDF to Images | `pdf-to-jpg` (`pdf_007`) | Multi-format image export option on image converter |
| #79 | Remove PDF Password | `unlock-pdf` (`pdf_013`) | Identical operation to Unlock PDF |
| #80 | Encrypt PDF | `protect-pdf` (`pdf_014`) | Identical operation to Protect PDF |
| #81 | Decrypt PDF | `unlock-pdf` (`pdf_013`) | Identical operation to Unlock PDF |
| #83 | Restrict PDF Printing | `set-pdf-permissions` (#82) | Permission flag option inside Set PDF Permissions |
| #84 | Restrict PDF Copying | `set-pdf-permissions` (#82) | Permission flag option inside Set PDF Permissions |
| #85 | Restrict PDF Editing | `set-pdf-permissions` (#82) | Permission flag option inside Set PDF Permissions |
| #92 | Optimize PDF | `compress-pdf` (`pdf_011`) | Optimization preset inside Compress PDF |
| #93 | Reduce PDF File Size | `compress-pdf` (`pdf_011`) | Synonym for Compress PDF |
| #104 | Make PDF Searchable | `ocr-pdf` (#103) | Identical operation (OCR text layer added to scanned PDF) |
| #105 | Extract Text from PDF | `extract-pdf-text` (#171) | Duplicate across Group 07 & Group 11 |
| #106 | Extract Images from PDF | `extract-pdf-images` (#172) | Duplicate across Group 07 & Group 11 |
| #107 | Extract Tables from PDF | `extract-pdf-tables` (#173) | Duplicate across Group 07 & Group 11 |
| #114 | Detect Document Orientation | `auto-rotate-scanned-pages` (#110) | Orientation detection is the detection mode of auto-rotate |
| #159 | Export PDF Form Data | `extract-pdf-form-data` (#179) | Duplicate across Group 09 & Group 11 |
| #178 | Extract PDF Metadata | `pdf-metadata-viewer` (`pdf_024`) | Duplicate with PDF Metadata Viewer |
| #185 | Export PDF Data to JSON | `pdf-to-json` (#15) | Consolidated: both export structured PDF document/page/table/form data to `.json` |
| #187 | Compare PDF Text | `pdf-comparison` (`pdf_025`) | Mode option (text diff) inside Compare PDF |
| #188 | Compare PDF Pages Visually | `pdf-comparison` (`pdf_025`) | Mode option (pixel diff) inside Compare PDF |
| #190 | Detect Differences Between PDF Versions | `pdf-comparison` (`pdf_025`) | Synonym for Compare PDF Documents |
| #217 | PDF/A Converter | `pdf-to-pdfa` (#17) | Duplicate across Group 01 & Group 15 |
| #233 | PDF Information Viewer | `pdf-metadata-viewer` (`pdf_024`) | Synonym for PDF Metadata Viewer |

### Explicit Rulings on Similar Pairs Kept Separate
- **#10 `PDF to TXT` vs #171 `Extract PDF Text`:** Kept **separate**. `#10 PDF to TXT` is a document format conversion (Group 01) producing a downloadable `.txt` file; `#171 Extract PDF Text` is a data extraction tool (Group 11) with page-range/structured JSON/text output options (`#105 Extract Text from PDF` is consolidated into `#171`).
- **#15 `PDF to JSON` vs #185 `Export PDF Data to JSON`:** **Consolidated** (`#185` -> `pdf-to-json` `#15`) because both serialize PDF content/structure/metadata into `.json` output.
- **#140 `Generate Document Outline` (AI, Group 08) vs #197 `PDF Document Outline` (Productivity, Group 13):** Kept **separate** — `#140` uses AI to synthesize an outline from body text, whereas `#197` reads/edits the PDF's embedded bookmark tree.

---

## 5. Batch-Mode Entries (`12` entries -> Multi-File Mode, Not Separate Engines)

Group 14 (`#205`–`#216`): `Batch Merge PDF`, `Batch Compress PDF`, `Batch Convert PDF`, `Batch OCR PDF`, `Batch Watermark PDF`, `Batch Rename PDF`, `Batch Protect PDF`, `Batch Extract PDF Data`, `Batch Optimize PDF`, `Batch Remove Metadata`, `Batch PDF Processing`, `Batch Download as ZIP`.
- Handled by enabling multi-file upload + ZIP packaging on the underlying tool engines (`max_files > 1`), not 12 separate engines. Stored as `ARCHIVED` with `merged_into_id` pointing to the respective base tool where applicable.

---

## 6. Platform Feature Entries (`11` entries -> Not Processing Tools)

- **Group 13 productivity features (`4`):** `#201` Recently Opened PDFs, `#202` Favorite PDF Tools, `#203` PDF Document History, `#204` PDF Processing Presets (implemented as user account & workspace UI features).
- **Group 16 automation/API features (`7`):** `#237` PDF Workflow Automation, `#238` PDF Processing API, `#239` PDF Webhook Notifications, `#240` Scheduled PDF Processing, `#241` PDF Workflow Templates, `#242` PDF Processing Job Manager, `#243` PDF Processing Queue Manager (separate platform work package; not exposed as file-upload tools).

---

## 7. Next Checkpoint

Catalog report finalized (`243` named entries → `198` unique user-facing tools, `22` consolidated, `12` batch-mode, `11` platform features, `22` verified `READY` with real-file `pytest` tests, `3` `ENGINE_UNAVAILABLE`, `173` `PLANNED`). Proceeding to **Step 3 (`V15+` Flyway migrations + seed pipeline)**.
