# ANTIGRAVITY MASTER PROMPT — COMPLETE THE PDF TOOLS PLATFORM (ShadowTools)

You are working **inside an existing, running project**. Do not create a new project, do not rewrite the architecture, do not remove working features. Read the code first, reuse what exists, extend it, and finish what you start. Do not stop after a plan or after creating tables: implement, run, test, and report honestly.

---

## 0. READ THIS FIRST — CURRENT STATE OF THE PROJECT (verified, do not re-invent)

Monorepo root `tool_all/`:

| Part | Path | Stack |
|---|---|---|
| Backend | `shadowtools-backend` | Spring Boot 3.5, Java 25, JPA/Hibernate, **Flyway** (migrations `V1`–`V14` exist, next is **V15**), MapStruct, Spring Security (JWT, authority `ADMIN_ACCESS`), Redis cache (`RedisCacheConfig`), PostgreSQL (tests use **H2** — no partial indexes, keep SQL portable) |
| Frontend | `shadowtools-frontend` | **Next.js 16 (App Router) — it is NOT the Next you know. Read `shadowtools-frontend/AGENTS.md` and the guides in `node_modules/next/dist/docs/` before writing routing/metadata/caching code.** React 19, TypeScript, Redux Toolkit, Tailwind, shadcn/Radix, react-hook-form + zod, i18n `en`/`kh` |
| Worker | `shadowtools-worker` | Python (FastAPI) — real PDF engines live in `app/tools/*`, runner in `app/runner.py`, validation in `app/validation.py`, page ranges in `app/pageranges.py`, AI layer in `app/ai` |
| Catalog source | `catalog/categories.json`, `catalog/tools.json`, `scripts/build_catalog.py`, `scripts/generate_seed_sql.py`, `scripts/pdf_tool_details.py`, `database/` | existing seed pipeline — extend it, do not replace it |

### Existing data model (reuse it — do NOT create a parallel `pdf_*` copy of it)
- `tool_categories` (code, slug unique, name, icon, status `ACTIVE|PLANNED|DISABLED`, sort_order, intro content, soft delete, audit fields) — currently 15 categories; **PDF Tools = `cat_pdf`, the only ACTIVE one**.
- `tool_definitions` (code unique, **slug unique globally** since V14, category_id, name, short_description, strategy, engine, tier, premium, `status`, active, featured, sort_order, version_label, limitations, seo_title, seo_description, keywords, `definition_json` (files rules + option schema + howTo + faq + output), related_slugs, use_count, soft delete, audit fields). Currently 310 tools: **22 IMPLEMENTED, 3 BLOCKED (Office converters needing LibreOffice), 285 PLANNED.**
- `ToolStatus` enum = `PLANNED, DESIGNED, IN_PROGRESS, IMPLEMENTED, TESTED, READY, BLOCKED`; **`isUsable()` = IMPLEMENTED/TESTED/READY**. Public API only returns *usable* tools whose worker reports them available (`workerClient.availableTools()`); planned/blocked tools are hidden from the public site and the sitemap.
- Jobs: `processing_jobs` + `features/jobs` (`JobServiceImpl`, uploads via `POST /api/v1/public/jobs` multipart, tool resolved by slug, worker call, secure download). Favorites/history in `features/account`. Plan limits only (`PlanLimitService`: max file MB / pages) — **no billing, no subscriptions, no pricing**.
- Images/files: base64 in `stored_files` via `features/files` (do not add a file-storage product here).

### Existing public URL scheme (already decided by the product owner — keep it)
- `/{tool-slug}` is the canonical tool URL (e.g. `/merge-pdf`).
- `/tools/{tool-slug}` and `/tools/{category}/{tool-slug}` render the same page (no redirects); canonical always points to `/{tool-slug}`; wrong category → 404.
- `/tools` = searchable explorer (`?category=`, `?q=`), `/categories` = category listing. **There are no redirect pages; never add `redirect()` routes. Unknown paths return a plain 404.**
- Backend single detail endpoint: `GET /api/v1/public/tools/{slug}`. List/search: `POST /api/v1/public/tools/all` (page size max 15 in UI). Categories: `GET /api/v1/public/categories?search=`.
- Tool pages already render through one shared component `components/site/tool-page.tsx` + `components/tools/tool-workspace.tsx` (dropzone, options form, progress, result panel). **Extend these; do not create per-tool pages.**

### Decisions the product owner has already made (never reintroduce)
- Removed on purpose: plans admin, usage quotas UI, blog, jobs admin page, FAQ admin pages (old `faqs` table), pricing/billing/subscription, extra public pages, role flags/permissions matrix. Roles: `USER` = customer, any other role = staff with `ADMIN_ACCESS`.
- Do not bring back pricing pages or payments. `premium` stays only as a simple "restricted tool" flag (users are told to ask an administrator).
- Only tools that actually work are visible/usable publicly. No "coming soon" cards, no fake upload boxes.
- Never fake processing, never show success for something that was not processed.
- Nothing is committed unless the owner asks. Do not commit, push, or rewrite git history.

### Frontend conventions you MUST follow (copy existing patterns, read an existing admin page first)
- Admin list pages follow the Users/Roles pattern: `useServerList` hook, API-side search/filters, `#` column, eye/edit/delete actions, **page size 15**, header search + filter, detail modal with an **Audit** section, forms in `EntityFormModal`/`DetailModal`, 2-per-row field layout, buttons same height, "New" button style shared.
- Filters live in `src/constants/filters/index.ts`; table column factories live in `src/components/tables/*`; endpoints in `src/constants/api/endpoints.ts`; routes in `src/constants/app-routes/routes.ts`; errors via `lib/errors.ts` (`getErrorMessage`); friendly 404/error pages.
- Use the custom components in `src/components/custom` (`AppButton`, `AppCard`, `AppAlert`, `AppProgress`, `AppBadge`, `AppInput`, `AppCombobox`, `AppDatePicker`, `AppImage`, `PageHeader`…) and `AppImage` for images. Navigation must use `hooks/use-router.ts` (wrapper that drives the global top progress bar; progress shows only for real page changes, never for buttons/pagination).
- UI: iOS-style modern, responsive, light + dark, Khmer-safe line-heights. All user-visible strings through i18n (`en`/`kh`); `npm run i18n:check` must pass.
- Backend conventions: feature packages (`controller/dto/mapper/models/repository/service/impl`), `ApiResponse` wrapper, `BusinessException`, `@Cacheable/@CacheEvict` with Redis caches registered in `RedisCacheConfig`, soft delete + audit fields via `BaseUUIDEntity` (has `@Version`: **`save()` returns a merged copy — always use the returned instance**), MapStruct with `@Named` guards for string role/plan fields, audit logging for admin writes.
- Privacy: never put the owner's personal data (name/email) in code, seeds, logs, commands or URLs. Admin account already exists; start the backend with `APP_INIT_CREATE_ADMIN=false`.

### How to run / test (use exactly these)
- Backend tests: `cd shadowtools-backend && mvn -o clean test` (`clean` is required). Run: kill old JVM first (`pkill -f "spring-boot:run"; pkill -f ShadowToolsApplication`), then `APP_INIT_CREATE_ADMIN=false mvn -q spring-boot:run -Dspring-boot.run.profiles=local` (log to a file).
- Frontend: `npm run dev` (port 4000), `npx tsc --noEmit`, `npm test` (vitest, currently 45 tests), `npm run i18n:check`, `npm run build`. After deleting/moving pages run `rm -rf .next/types .next/dev/types`.
- DB inspection: `docker exec shared-postgres psql -U postgres -d shadowtools`.
- Worker: its own `pytest` suite (`shadowtools-worker/tests`). Add engine tests there.

---

## 1. OBJECTIVE

Turn the existing PDF Tools category into a **complete, database-driven PDF platform** comparable to iLovePDF / Smallpdf / PDF24 / Adobe Acrobat Online, supporting up to ~243 catalogued tools, **where an administrator can create a tool, configure upload rules, options, engine, content, steps, formats, limitations, FAQs, related tools and SEO in the Admin, preview it, and publish it without anyone writing a new frontend page.**

Honesty rule (non-negotiable): a tool becomes publicly usable **only** when a real, tested engine exists. The catalog may contain 243 records; the platform must never imply they all work.

---

## 2. RECONCILIATION RULES (the original brief conflicts with the existing project in places — follow these decisions)

1. **No duplicate schema.** The original brief names `pdf_categories`, `pdf_tools`, … Do **not** build a parallel stack. Extend `tool_categories` / `tool_definitions` (they already serve every category on the site). New child tables use the `tool_` prefix (e.g. `tool_translations`, `tool_content_sections`, `tool_steps`, `tool_faqs`, `tool_related`, `tool_options`, `tool_option_choices`, `tool_formats`) so the other 14 categories can reuse them later. If you believe a `pdf_*` name is truly needed, justify it in the report.
2. **The 16 "categories" are groups inside PDF Tools.** The site currently has 15 top-level categories with PDF Tools as one of them. Model the 16 as **child groups of `cat_pdf`** (add `parent_id` to `tool_categories`, plus `level`/grouping flags as needed) rather than 16 new top-level categories that would flood the navbar and break `/categories`. Public UI: `/categories` lists top-level categories; the PDF Tools category/explorer shows the 16 groups as filter chips/sections. Admin manages both levels. Tool URLs stay `/{slug}` (canonical), so group slugs never appear in tool URLs. Group landing: `/tools?category=pdf-tools&group=convert-pdf` (no redirect pages). The example URLs in the brief (`/tools/pdf-tools/pdf-to-powerpoint`, `/tools/pdf-tools/convert-pdf`) → tool URLs keep working via the existing `/tools/{category}/{tool}` route (category = top-level `pdf-tools`); **group** pages use the query form above. Document this decision.
3. **Lifecycle states.** The brief lists `PLANNED, CONFIGURATION_INCOMPLETE, ENGINE_UNAVAILABLE, READY, ENABLED, DISABLED, PUBLISHED, ARCHIVED`. Do not mix implementation state with visibility in one column. Use two axes and migrate existing rows without breaking `isUsable()`:
   - **Implementation status** (`ToolStatus`): `PLANNED`, `CONFIGURATION_INCOMPLETE`, `ENGINE_UNAVAILABLE`, `READY` (keep existing `DESIGNED/IN_PROGRESS/IMPLEMENTED/TESTED/BLOCKED` only if you can map them cleanly; otherwise migrate to the new set with a Flyway data migration and update every usage and test).
   - **Visibility flags**: `enabled` (admin on/off), `published` (visible to public), `archived`.
   - **Usable publicly = implementation READY (verified engine) AND enabled AND published AND category not DISABLED AND worker reports the engine as available.** A DB record alone never makes a tool usable. The admin UI must show *why* a tool is not usable (missing engine / incomplete config / disabled / unpublished).
4. **Premium / quotas.** Keep the existing simple `premium` (restricted) flag and `PlanLimitService` limits (max file MB / pages). Do **not** add pricing, subscriptions, payments or a quota/usage admin UI (the owner removed them). "Usage statistics" = per-tool counters (`use_count`, daily stats table) shown on the admin dashboard only.
5. **Guest vs registered.** Keep the current behavior: public tool use without login; favorites/history only for signed-in users (DB-backed). Do not add guest accounts.
6. **Content language.** English + Khmer via translation tables/columns; the UI language switch already exists (`LocaleSwitcher`, server `getT`). One page per tool, never one per language.
7. **Existing 25 PDF tools and their slugs must keep working** (22 implemented). Map them onto the new catalog; never change a working slug (if the new catalog implies a different slug, keep the old one as the canonical slug and document the mapping).
8. **Test data cleanup.** The DB contains soft-deleted junk categories named "Zz Test Cat" (`del_…` codes). Remove them in a migration; make sure tests clean up after themselves.

---

## 3. THE 16 GROUPS

01 Convert PDF · 02 Convert to PDF · 03 Organize PDF · 04 Edit PDF · 05 PDF Security · 06 Compress & Optimize · 07 OCR & Scanning · 08 AI PDF Tools · 09 PDF Forms · 10 PDF Signatures · 11 Extract PDF Data · 12 PDF Comparison · 13 PDF Productivity · 14 Batch PDF Tools · 15 Advanced PDF Tools · 16 Automation & API

Each group: code, slug, EN/KH name + description, icon, image, SEO, sort order, status; manageable in Admin.

## 4. THE MASTER CATALOG (243 named entries — all must be represented; none silently dropped)

**01 Convert PDF** — 1 PDF to Word | 2 PDF to Excel | 3 PDF to PowerPoint | 4 PDF to JPG | 5 PDF to PNG | 6 PDF to WebP | 7 PDF to TIFF | 8 PDF to SVG | 9 PDF to HTML | 10 PDF to TXT | 11 PDF to CSV | 12 PDF to Markdown | 13 PDF to EPUB | 14 PDF to RTF | 15 PDF to JSON | 16 PDF to XML | 17 PDF to PDF/A | 18 PDF to Images | 19 PDF to BMP | 20 PDF to GIF

**02 Convert to PDF** — 21 Word to PDF | 22 Excel to PDF | 23 PowerPoint to PDF | 24 JPG to PDF | 25 PNG to PDF | 26 WebP to PDF | 27 TIFF to PDF | 28 BMP to PDF | 29 GIF to PDF | 30 HEIC to PDF | 31 SVG to PDF | 32 HTML to PDF | 33 TXT to PDF | 34 CSV to PDF | 35 Markdown to PDF | 36 EPUB to PDF | 37 RTF to PDF | 38 ODT to PDF | 39 ODS to PDF | 40 ODP to PDF

**03 Organize PDF** — 41 Merge PDF | 42 Split PDF | 43 Organize PDF Pages | 44 Remove PDF Pages | 45 Extract PDF Pages | 46 Rearrange PDF Pages | 47 Rotate PDF | 48 Add Blank Pages | 49 Duplicate PDF Pages | 50 Reverse PDF Pages | 51 Sort PDF Pages | 52 Crop PDF | 53 Resize PDF Pages | 54 Change PDF Page Size | 55 Add Page Numbers | 56 Add Headers and Footers | 57 Remove Blank Pages | 58 Interleave PDF Pages

**04 Edit PDF** — 59 Edit PDF | 60 Edit PDF Text | 61 Add Text to PDF | 62 Add Images to PDF | 63 Add Shapes to PDF | 64 Draw on PDF | 65 Highlight PDF | 66 Underline PDF Text | 67 Strikethrough PDF Text | 68 Add Comments to PDF | 69 Add Sticky Notes | 70 Add Watermark | 71 Remove Watermark | 72 Add PDF Background | 73 Change PDF Background Color | 74 Add Links to PDF | 75 Edit PDF Metadata | 76 Add Stamps to PDF

**05 PDF Security** — 77 Protect PDF with Password | 78 Unlock PDF | 79 Remove PDF Password | 80 Encrypt PDF | 81 Decrypt PDF | 82 Set PDF Permissions | 83 Restrict PDF Printing | 84 Restrict PDF Copying | 85 Restrict PDF Editing | 86 Redact PDF | 87 Permanently Remove Sensitive Information | 88 Remove Hidden Information | 89 PDF Password Strength Checker | 90 Verify PDF Integrity

**06 Compress & Optimize** — 91 Compress PDF | 92 Optimize PDF | 93 Reduce PDF File Size | 94 Flatten PDF | 95 Linearize PDF | 96 Repair PDF | 97 Remove Duplicate PDF Objects | 98 Remove Embedded Images | 99 Convert PDF to Grayscale | 100 Convert PDF to Black and White | 101 Remove PDF Metadata | 102 Remove Embedded Fonts

**07 OCR & Scanning** — 103 OCR PDF | 104 Make PDF Searchable | 105 Extract Text from PDF | 106 Extract Images from PDF | 107 Extract Tables from PDF | 108 Scan to PDF | 109 Detect PDF Document Language | 110 Auto Rotate Scanned Pages | 111 Deskew Scanned PDF | 112 Remove Scan Noise | 113 Enhance Scanned PDF | 114 Detect Document Orientation | 115 OCR Selected Pages | 116 OCR Selected Region | 117 OCR to Word | 118 OCR to Excel | 119 OCR to TXT | 120 OCR to CSV | 121 OCR to JSON | 122 OCR Handwriting | 123 OCR Receipt | 124 OCR Invoice | 125 OCR ID Card | 126 OCR Passport

**08 AI PDF Tools** — 127 Chat with PDF | 128 Summarize PDF | 129 Translate PDF | 130 Ask Questions About PDF | 131 Extract Key Information with AI | 132 Generate PDF Report | 133 Generate Questions from PDF | 134 Generate Quiz from PDF | 135 Compare Two PDFs with AI | 136 Detect Changes Between PDFs | 137 Explain Complex Documents | 138 Extract Dates and Deadlines | 139 Extract Names and Entities | 140 Generate Document Outline | 141 Convert PDF into Study Notes | 142 Generate Flashcards | 143 Identify Important Clauses | 144 Document Classification | 145 Extract Action Items | 146 Generate Executive Summary | 147 Detect Contradictions | 148 Cross-Document AI Search | 149 AI Proofreading | 150 AI Grammar Correction | 151 AI Document Rewriting

**09 PDF Forms** — 152 Create PDF Forms | 153 Fill PDF Forms | 154 Extract PDF Form Fields | 155 Edit PDF Form Fields | 156 PDF Form Builder | 157 Auto-Fill PDF Forms | 158 Import PDF Form Data | 159 Export PDF Form Data | 160 Flatten PDF Forms | 161 PDF Form Templates | 162 Validate PDF Form Fields

**10 PDF Signatures** — 163 Sign PDF | 164 Request Electronic Signature | 165 Verify PDF Signature | 166 Add Digital Certificate | 167 Validate Digital Certificate | 168 Add Multiple Signature Fields | 169 Signature Placement Tool | 170 Verify Document Signature Integrity

**11 Extract PDF Data** — 171 Extract PDF Text | 172 Extract PDF Images | 173 Extract PDF Tables | 174 Extract PDF Links | 175 Extract PDF Annotations | 176 Extract PDF Attachments | 177 Extract PDF Bookmarks | 178 Extract PDF Metadata | 179 Extract PDF Form Data | 180 Extract PDF Fonts | 181 Extract PDF Page Dimensions | 182 Extract PDF Colors | 183 Extract PDF Structured Data | 184 Extract PDF Key-Value Pairs | 185 Export PDF Data to JSON

**12 PDF Comparison** — 186 Compare PDF Documents | 187 Compare PDF Text | 188 Compare PDF Pages Visually | 189 Compare PDF Metadata | 190 Detect Differences Between PDF Versions

**13 PDF Productivity** — 191 PDF Reader | 192 PDF Full-Text Search | 193 Search and Highlight PDF | 194 Find and Replace PDF Text | 195 PDF Bookmark Manager | 196 PDF Table of Contents Generator | 197 PDF Document Outline | 198 PDF Reading Mode | 199 PDF Presentation Mode | 200 PDF Page Thumbnail Viewer | 201 Recently Opened PDFs | 202 Favorite PDF Tools | 203 PDF Document History | 204 PDF Processing Presets

**14 Batch PDF Tools** — 205 Batch Merge PDF | 206 Batch Compress PDF | 207 Batch Convert PDF | 208 Batch OCR PDF | 209 Batch Watermark PDF | 210 Batch Rename PDF | 211 Batch Protect PDF | 212 Batch Extract PDF Data | 213 Batch Optimize PDF | 214 Batch Remove Metadata | 215 Batch PDF Processing | 216 Batch Download as ZIP

**15 Advanced PDF Tools** — 217 PDF/A Converter | 218 PDF/A Validator | 219 PDF Portfolio Creator | 220 PDF Booklet Maker | 221 N-up PDF | 222 PDF Imposition Tool | 223 Split PDF by File Size | 224 Split PDF by Page Count | 225 Split PDF by Bookmarks | 226 Split PDF by Text | 227 PDF Print-Ready Converter | 228 Add Bleed to PDF | 229 Add Margins to PDF | 230 QR Code Generator for PDF | 231 PDF Page Dimension Analyzer | 232 PDF Font Analyzer | 233 PDF Information Viewer | 234 PDF Metadata Viewer | 235 PDF Page Count Analyzer | 236 PDF File Size Analyzer

**16 Automation & API** — 237 PDF Workflow Automation | 238 PDF Processing API | 239 PDF Webhook Notifications | 240 Scheduled PDF Processing | 241 PDF Workflow Templates | 242 PDF Processing Job Manager | 243 PDF Processing Queue Manager

### Catalog validation (do this BEFORE writing migrations; output as `docs/pdf-catalog-report.md` and as an admin-visible report)
- Verify all 243 names are present exactly once in the source list; assign unique `code` + `slug` (kebab-case, globally unique — slugs are the public URL).
- Reconcile with the existing 25 PDF tools in `catalog/tools.json` (e.g. `merge-pdf`, `compress-pdf`, `sign-pdf`, `word-to-pdf` …): keep existing slugs/codes, merge duplicates, never delete a record silently.
- Identify overlaps and decide per case: separate user-facing tool vs. a *capability/option of another tool*. Known overlaps to rule on and document (non-exhaustive): PDF to Images (#18) vs PDF to JPG/PNG; Extract Text (#105/#171/#10); Extract Images (#106/#172); Extract Tables (#107/#173); PDF Metadata Viewer/Information Viewer (#178/#233/#234); Reduce PDF File Size/Optimize/Compress (#91–93); Remove Password/Unlock/Decrypt (#78/#79/#81); Protect/Encrypt (#77/#80); Remove PDF Metadata (#101/#214); Compare (#186–190, #135–136); Restrict Printing/Copying/Editing vs Set Permissions (#82–85); Favorite tools/Recently opened/History/Presets (#201–204) are **platform features, not processing tools**; Batch tools (#205–216) are **a mode of the underlying tool**, not 12 separate engines; Automation & API (#237–243) are **product/platform features** (API keys, webhooks, scheduler, queue manager) and need a separate scope decision.
- Report: total entries (243), final unique user-facing tool count, consolidated entries (with target), platform features, per-state counts, tools missing an engine/config.
- Never inflate: if a tool is consolidated, keep its record (state `ARCHIVED`/`merged_into` pointer or alias slug resolving to the target **without redirect pages** — the old slug renders the target tool’s page or 404, decide and document).

---

## 5. DATABASE (Flyway V15+, PostgreSQL **and** H2-compatible)

Review the current schema (`V1`–`V14`, `shadowtools-backend/src/main/resources/db/migration`) first. Then, as incremental migrations (never edit applied ones):
- `tool_categories`: `parent_id` (self FK), group flag/level; EN/KH translations.
- `tool_definitions`: extend instead of replacing — implementation status set (§2.3), `enabled`, `published`, `archived`, `new_flag`, `popular_flag`, `icon`, `thumbnail_file_id`, `banner_file_id`, `engine_code` (+ FK/check against the registry list), `merged_into_id` (nullable).
- New child tables (all with PK UUID, FKs, unique constraints, indexes, timestamps, soft delete where sensible, audit fields):
  `tool_translations`(tool_id, locale, name, short_description, description, seo_title, seo_description, keywords, UNIQUE(tool_id, locale)); `category_translations`;
  `tool_upload_config` (accept extensions, MIME types, max size MB, max files, max pages, multiple, messages);
  `tool_processing_config` (engine code, method, input/output formats, timeout, retry policy, queue, limits, output naming, output mime/extension);
  `tool_formats` (direction IN/OUT, extension, mime); `tool_options` (+ `tool_option_choices`; types: select, radio, checkbox, switch, number, text, textarea, slider, color, page-range, file, conditional `visible_when`; validation, default, label/description translations, sort order);
  `tool_content_sections` (section key/type, title/subtitle/body_html per locale, sort order, visible); `tool_steps` (title/description per locale, icon, image, sort order); `tool_limitations` (translated, sort order, active); `tool_faqs` (question/answer/html per locale, sort order, active); `tool_related` (tool_id, related_tool_id, sort order, must reference a **published, usable** tool at render time);
  `tool_stats_daily` (tool_id, day, runs, failures).
- Keep `processing_jobs` and extend it (progress, status set `QUEUED, UPLOADING, VALIDATING, PROCESSING, COMPLETED, FAILED, CANCELLED, EXPIRED`) plus job-file/result tables only if the current structure cannot hold multi-file input/output; reuse before adding.
- Migrate the existing `definition_json` (files/options/howTo/faq/output) into the relational tables with a data migration, and keep a compatibility read path until the frontend/worker consume the new tables; then remove `definition_json` usage cleanly (do not leave two sources of truth).
- Seed script: generate from the catalog source (extend `scripts/build_catalog.py` / `generate_seed_sql.py` / `scripts/pdf_tool_details.py`), idempotent, deterministic. Every tool gets: unique code/slug, correct group, **tool-specific** description, formats, upload limits, applicable options, tool-specific steps, limitations that really apply, useful FAQs (no copy-pasted generic text), related tools, SEO, EN + KH translations (real Khmer, reviewed for natural wording; if unsure mark `needs_review`), engine mapping, honest status. Tools without an engine: `PLANNED` / `ENGINE_UNAVAILABLE`, never usable.
- Seed report (`docs/pdf-seed-report.md`): totals for categories/groups, catalog records, unique tools, duplicates, consolidated, missing configurations, missing engines, ready, planned, published.

## 6. BACKEND

Public API (extend `PublicCatalogController` / jobs; keep responses wrapped in `ApiResponse`; keep **single** tool detail endpoint `GET /api/v1/public/tools/{slug}`):
list groups/categories, list/search tools (paged, size ≤ 15 in UI, API cap stays), tool detail with configuration + options + steps + sections + FAQs + related (published/usable only), upload+process (`POST /api/v1/public/jobs`), job status, secure download, cancel, retry.
Admin API under `/api/v1/admin/**` (authority `ADMIN_ACCESS`, audit-logged): categories/groups CRUD + reorder + translate; tools CRUD, duplicate, publish/unpublish, enable/disable, archive, bulk actions; upload/processing/format/option/content/step/limitation/FAQ/related/SEO management; preview; dashboard statistics; catalog report endpoint. All validated (`@Valid`, slug pattern `^[a-z0-9-]+$`), paginated (`PaginationResponse`), correct HTTP codes, friendly messages, cache eviction on every write.

**Engine registry (security-critical):** a fixed, compiled map `engineCode → engine implementation` (Java enum/registry on the backend side that validates and routes; actual processing in the Python worker registry). Database values are **identifiers only** — never class names, shell commands, scripts or paths; reject unknown engine codes at save time and at execution time. Engine families: conversion, merge, split, compression, editing, security, OCR, extraction, image, forms, signature, comparison, AI, automation. Reuse `shadowtools-worker/app/tools/*`; add new ones there with tests.

**Jobs:** do not block HTTP threads for long work — async via the worker/queue already in place (Redis if present; otherwise extend the existing mechanism, don't add a new broker without justification). Status tracking, progress, result, secure time-limited download bound to the job owner/anonymous token, cancel, retry, automatic cleanup of temp files/results (scheduled), disk path never exposed in errors.
**Upload hardening:** validate extension **and** magic bytes (MIME spoofing), size/page/file-count limits from the tool config *capped by plan limits*, reject encrypted/corrupt files with friendly messages, path-traversal-safe filenames (generate server-side names), isolated temp dirs, ZIP-bomb/decompression limits, per-job CPU/memory/time limits, per-IP/user rate limiting, no arbitrary command execution, authorized downloads only.

## 7. HTML CONTENT + SECURITY

Admin rich-content editor per section (EN and KH tabs): headings, paragraphs, lists, tables, links, images, icons, alert/info boxes, step guides, feature lists, simple layouts, videos (allow-listed embed hosts only), SEO text. Sections have title, subtitle, body HTML, order, visibility. **Sanitize server-side on save AND again on render** with an allow-list sanitizer (no `<script>`, no `on*` handlers, no `javascript:`/`data:` URLs except safe images, rel/target hardening on links, restricted elements/attributes, iframe only for allow-listed hosts). Add XSS tests. Live preview in Admin renders exactly what the public tool page will render (same component).

## 8. DYNAMIC TOOL PAGE (one reusable template)

Extend `components/site/tool-page.tsx` + `components/tools/*` so everything comes from the DB: header (icon, name, group, short description, Save tool), limits line, dropzone (config-driven messages/extensions/limits), dynamic options form (all field types, conditional visibility, validation, defaults), Process button, upload progress, processing status, success, download (file size, duration), retry, process another file, then **dynamic sections**: How to use, Features, Supported formats, Limitations, FAQ (accordion), Related tools, Additional HTML content. Content must be tool-specific. Handle loading/empty/error/success states, dark/light, mobile/tablet/desktop, keyboard accessibility. Spacing follows the other public pages; no visible breadcrumb trail in the header (breadcrumb JSON-LD is kept for SEO).
Example target — PDF to PowerPoint: "Turn each PDF page into a PowerPoint (.pptx) slide." limits 15 MB / 50 pages, option *Slide image quality* Low/Medium/High (default High, 150 DPI), steps/limitations/FAQ/related (PDF to JPG, PDF to PNG, JPG to PDF, PDF to Word, PDF to Excel) — **only if the engine truly exists; otherwise the tool stays non-public.**

## 9. ADMIN (match the existing admin pattern exactly)

Under the existing admin shell/sidebar: **PDF Dashboard** (categories, tools, published, draft, enabled, disabled, planned, tools with missing engines/incomplete config, jobs total/failed/succeeded, total usage), **Groups/Categories** CRUD + reorder + translations + icon/image + SEO, **Tools** list (API search/filter by group/status/engine/published, sort, page size 15, bulk actions, duplicate, archive, preview), and the **Tool wizard** (draft-saving, per-step validation): 1 Basic · 2 Group · 3 Upload config · 4 Input/Output formats · 5 Options · 6 Engine · 7 Limits · 8 How-to steps · 9 HTML content · 10 Limitations · 11 FAQs · 12 Related · 13 SEO · 14 Preview · 15 Publish. Publishing is blocked with a clear reason list when engine/config is incomplete. Detail modals include the Audit section. Reuse `DetailModal`, `EntityFormModal`, tables folder, filters constants.

## 10. USER FEATURES, i18n, SEO

Favorites (existing), recently used tools, recent jobs and download history for signed-in users; processing status history. EN + KH for every user-facing string/content (categories, tools, options, messages, steps, FAQs, limitations, SEO); Khmer-safe fonts/line-height; one page per tool. SEO per category/group/tool: title, description, keywords, canonical (`/{slug}`), Open Graph/Twitter, social image, robots/indexing status (only usable tools indexable), JSON-LD (SoftwareApplication, FAQPage, BreadcrumbList), sitemap built from usable tools only (`/sitemap` endpoint feeds `app/sitemap.ts`).

---

## 11. ENGINES — BE REALISTIC AND EXPLICIT

Implement real engines in this order and enable a tool only after its engine passes tests:
1. Already working (22): keep and test.
2. High-value, low-risk with existing libs (PDFBox/pypdf/PyMuPDF/Pillow): conversions PDF↔images, text extraction, page operations (rotate/crop/reorder/duplicate/reverse/blank pages/page numbers/headers-footers/watermark), metadata view/edit/remove, merge/split variants, flatten/linearize/repair/grayscale, protect/unlock/permissions.
3. LibreOffice-based (Word/Excel/PowerPoint/ODF/RTF/EPUB↔PDF): only if LibreOffice is actually available in the worker image; if not, `ENGINE_UNAVAILABLE` (that is why 3 tools are BLOCKED today).
4. OCR (Tesseract/PaddleOCR + OpenCV): only with the engine and language packs installed and verified.
5. AI tools: only with a configured LLM provider; make provider/keys environment-driven, never hard-coded; honest “not configured” state otherwise.
6. Signatures/PKI, forms builder, redaction, PDF/A validation, comparison: implement only with proper libraries and tests; otherwise `PLANNED`.
7. Platform-type entries (batch, API, webhooks, scheduler, queue manager, reader/productivity): treat as separate platform work packages; list them in the report as *not tools*, do not fake them as processing tools.
Do not install heavy libraries without need; check licenses (AGPL/commercial: note PyMuPDF/iText implications in the report). Do not claim a tool works unless a test processes a real file end-to-end.

## 12. TESTING (run everything, fix instead of ignoring)

- Backend: API tests for categories/tools/CRUD/config/content/upload/jobs/download/authorization/rate-limit/cleanup, migration + seed tests (counts, uniqueness, FK integrity, H2-compatible), sanitizer/XSS tests, engine-registry rejection tests. `mvn -o clean test` green.
- Worker: pytest per engine with real sample PDFs (and malformed/encrypted/oversized cases).
- Frontend: `npx tsc --noEmit`, `npm test`, `npm run i18n:check`, `npm run build` (production build) green; add tests for dynamic form fields, conditional options, tool-page sections, content sanitization on render.
- Browser verification (real app, light+dark, EN+KH, desktop/tablet/mobile): home, `/categories`, `/tools` (search, group filter, pagination 15), a tool page for each engine family, upload validation errors, process → progress → download, favorites, admin wizard create → preview → publish → visible publicly, unpublish → disappears, XSS payload rejected, unauthorized download blocked, path traversal rejected.
- Security checks listed in §6/§7 must each have a test or a documented manual check.

## 13. WORKING ORDER (follow, and report at each checkpoint)

1. Inspect repo (read §0 files above; run the app; list current tools/status counts).
2. Produce and commit-free write `docs/pdf-catalog-report.md` (validation, overlaps, final count) — **stop and show me this report before schema work if the final unique count differs materially from 243 or any consolidation is unclear.**
3. Design + migrations (V15+), seed generator, seed report.
4. Backend: registry, config/content/admin APIs, jobs hardening, sanitizer.
5. Worker engines (phase list in §11), with tests.
6. Frontend: dynamic tool page, public explorer/group filters, admin dashboard/lists/wizard/editor/preview, i18n.
7. Favorites/history/stats, SEO/sitemap.
8. Full test + build + browser pass; fix everything found; re-run.
9. Final report.

## 14. FINAL REPORT (required, honest — do not round up)

Groups implemented · catalog entries created (243?) · final unique tool count · consolidated/duplicate tools (with mapping) · platform-feature entries · DB tables created/changed · APIs added/changed · frontend components · admin features completed · engines completed (list) · **tools fully working (name each, proof = test)** · tools still PLANNED / ENGINE_UNAVAILABLE (with reason) · tests run with pass/fail counts · build results · security findings (fixed / open) · remaining work · anything you could not verify. Never write "complete" for anything that is not processing real files in a test.

## 15. GUARDRAILS

Work in the existing project; no new project. Don't remove working features; don't change working slugs. No fake UIs. No redirects. No pricing/billing. No commits or pushes unless asked. No personal data in code or logs. No execution of anything taken from DB values. When something is ambiguous and the answer changes the data model or product behaviour, state the assumption in the report (or ask once, up front) instead of guessing silently.

When you believe you are done, say **"DONE — ready for review"** and attach the final report; I will review the result.
