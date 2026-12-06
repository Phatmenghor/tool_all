# ANTIGRAVITY MASTER PROMPT v2 — COMPLETE ALL 15 CATEGORIES (ShadowTools)

You are the implementing engineer. Claude is the **manager/reviewer**: you work in phases, stop at each **GATE**, and send a `HANDOFF FOR CLAUDE REVIEW` block (format in §14). You do not proceed past a gate until the manager says "approved".

This prompt **extends** `ANTIGRAVITY_PDF_PLATFORM_PROMPT.md` (repo root) — its §0 (project state), §2 (reconciliation rules), §5–§9 (schema, backend, HTML security, tool page, admin) and §15 guardrails **remain in force**. Also read `docs/pdf-catalog-report.md` and `docs/research/part-1-existing-catalog-gap-analysis.md` completely before doing anything. Where this prompt differs, this prompt wins.

---

## 0. OWNER DECISIONS (final — do not re-ask)

1. **Format/type landing pages = PRESET entries, not separate engines.** One canonical engine per outcome. Where the catalog has several one-direction/one-type pages (PNG→JPG, JPG→PNG, WiFi QR, vCard QR, Age Calculator…), keep each as a **preset entry**: its own slug, SEO, steps/FAQ/translations, preselected options, **no own engine** (`preset_of_id` → parent tool). Pure duplicates of the same outcome (e.g. Bulk Image Compressor) are **batch mode** of the parent, not entries. Presets render the parent's tool UI at their own `/{slug}` with their own canonical URL.
2. **AI:** no provider is configured yet. Use the existing worker AI layer (`shadowtools-worker/app/ai`: providers/contracts/service) with environment-driven configuration (provider, model, key). Never hard-code keys. AI tools stay `ENGINE_UNAVAILABLE` until a provider is configured **and** a recorded live-call test passes; provide a mock provider **only inside automated tests** (never at runtime). Document exactly which env vars to set.
3. **Software:** installing **LibreOffice, Tesseract (+ `eng`, `khm` data), FFmpeg, Poppler** in the worker Docker image is approved. FFmpeg must be an LGPL-compatible build (no `--enable-gpl/--enable-nonfree`). Before adding any library, record its license in `docs/licenses.md`; flag AGPL/GPL/commercial ones (e.g. PyMuPDF is AGPL: prefer pikepdf/pypdf/pdfplumber/pdfium where they suffice, or document the decision). Keep the local dev path working: if the software is absent locally the tool becomes `ENGINE_UNAVAILABLE`, never fake.
4. **Premium/tier flags:** clear them. Migration sets `premium=false` and `tier='FREE'` for all tools; keep the columns unused for now. No pricing, plans, quotas UI or billing (unchanged). Only the existing plan limits (max file MB/pages) apply.
5. **Consolidated/removed slugs return 404.** No redirects, no alias slugs. (Presets in #1 are real entries with their own pages, not aliases.)
6. Unchanged earlier decisions: 15 top-level categories; PDF has 16 child groups; canonical tool URL `/{slug}` (also `/tools/{slug}` and `/tools/{category}/{slug}`, no redirects, wrong category = 404); single backend detail endpoint `GET /api/v1/public/tools/{slug}`; public site shows only usable tools; nothing committed unless the owner asks; no personal data in code/logs; admin patterns (`useServerList`, tables folder, filters constants, custom components, page size 15); EN + KH i18n.

---

## 1. NON-NEGOTIABLE HONESTY RULES

- A tool is **COMPLETED** only when: real functionality, validation, error handling, responsive UI, EN/KH strings, SEO fields, **an automated test that exercises real input and verifies real output**, and (if file-based) a real-file end-to-end test. A page that renders, an HTTP 200, or a registry entry is not completion.
- No mock processing at runtime, no placeholder pages, no silent skipping. A tool that cannot be completed (missing engine/provider/license) is `BLOCKED` with the exact reason, never `COMPLETED`.
- Do not claim secure deletion, malware scanning, or encryption beyond what is implemented and tested.
- Never invent tools to inflate counts. Every addition needs a research justification (§4) and a duplicate check.

---

## 2. TRACKING (so work survives context loss)

Create and maintain, committed to nothing but kept in the repo working tree:
- `docs/implementation/catalog.json` — one record per tool: `id, code, slug, name, category, subcategory, kind (TOOL|PRESET|BATCH_MODE|PLATFORM_FEATURE), preset_of, runtime (CLIENT|SERVER|HYBRID|EXTERNAL), engine_code, priority (P0–P3), status (NOT_STARTED|IN_PROGRESS|BLOCKED|IMPLEMENTED|TESTING|COMPLETED), blocker, test_ref, notes`.
- `docs/implementation/PROGRESS.md` — phase, counts by status per category, decisions log, open questions, next steps. Update it at the end of every work session.
- `docs/implementation/duplicate-decisions.md` — one record per consolidation: Tool A, Tool B, functional comparison, duplicate yes/no, canonical, preserved features, reason.
- The database seed is generated **from** `catalog.json` (extend `scripts/` seed pipeline); `catalog.json` is the source of truth.

---

## 3. PHASED PLAN WITH GATES

Each phase ends with a verification run and a HANDOFF block. Do not start the next phase until approved.

### PHASE 0 — Platform runtime for non-file / client-side tools (BLOCKER for ~200 tools)
Problem (verified): usability currently requires the Python worker to report a tool (`CatalogServiceImpl` ≈ line 352) and the tool page assumes upload → job → download. Client-side tools can never become usable.
Deliver:
1. One shared **`ToolUsability`** rule used by list, detail, search, sitemap, related tools, favorites and job submit: usable = `status READY` ∧ `enabled` ∧ `published` ∧ `!archived` ∧ category not disabled ∧ **engine available**, where "available" = worker reports it (SERVER), or the tool's `engine_code` exists in the **client tool manifest** (CLIENT), or both (HYBRID), or the AI provider is configured and healthy (AI). The client manifest is a build-time JSON generated from the frontend registry and checked by a backend test (like the worker registry parity test).
2. **Client tool runtime** in the frontend: `src/tools/registry.ts` (engine_code → lazy `import()`), a typed `ClientTool` contract (input schema, run(), output kinds: text, json, table, image, file, download, copy), Web Worker support for heavy work, no network calls with user data.
3. **Non-file tool page layout** inside the existing shared `tool-page.tsx` / `components/tools/*`: input panel(s), options, live/manual run, output panel with copy/download/clear, examples, error states; file-based tools keep the existing dropzone flow. Config-driven by the DB option schema (already planned).
4. **Preset support:** `preset_of_id` + `preset_options_json`; preset pages reuse the parent UI.
5. Normalize `strategy` values (`CLIENT_SIDE`, `SERVER_PYTHON`, `AI_PROVIDER`, `JAVA_BACKEND`): migrate `PYTHON_WORKER` → `SERVER_PYTHON`. Clear premium/tier (decision #4).
6. Test harness: a shared test helper to run a client tool with fixtures; frontend tests for the runtime; backend tests for `ToolUsability`.
7. Prove it with **3 pilot client tools** (e.g. JSON Formatter, Case Converter, Percentage Calculator) end to end in the browser (light/dark, EN/KH, mobile).
GATE 0: manager reviews code, tests, browser.

### PHASE 1 — Finish the PDF platform items in flight
Admin 15-step tool wizard, rich HTML editor + live preview (sanitized, same renderer as public), group management UI, favorites/recent/history, SEO, EN/KH, browser QA — as specified in `ANTIGRAVITY_PDF_PLATFORM_PROMPT.md` §6–§10. Switch the public tool page to the relational tables and then remove `definition_json` as a second source of truth (data migration, tests).
GATE 1.

### PHASE 2 — Category research + catalog finalisation (before bulk implementation)
Follow §4. Produce `docs/research/<category>.md` for each of the 15 categories and update `catalog.json` + `duplicate-decisions.md`. Apply the consolidation map in §5 (decided defaults, you may propose changes with evidence). Output the new totals. GATE 2: manager approves the final catalog before large implementation begins.

### PHASE 3 — Client-side categories (no server software needed)
Developer, Text, Calculator, Date & Time, Color & Design, SEO & Marketing, Security & Privacy (client parts), QR & Barcode (generation/reading in browser), Education, Business calculators. Build **shared engines** first (diff, base/encoding, hashing/crypto via WebCrypto, color math, unit/quantity conversion, date/time via `Intl`/Temporal-compatible lib, schema/JSON-LD builders, QR/barcode lib), then thin tool UIs. Each tool: unit tests with fixtures + UI test + browser check. GATE 3 after each ~25 tools (report counts).

### PHASE 4 — Image engine and Office conversion
Image (Pillow/pyvips + client-side where small), worker image tools incl. batch/ZIP. LibreOffice in the worker image: Office↔PDF, ODF, RTF, EPUB where applicable; unblock the 3 BLOCKED tools. Real-file tests with fixtures. GATE 4.

### PHASE 5 — PDF breadth (remaining catalog)
Implement remaining PDF tools by engine family in the order of §6, each with real PDFs (normal, encrypted, corrupt, large, scanned). GATE 5 per family.

### PHASE 6 — OCR, AI, Audio, Video, document generators
OCR (Tesseract, `eng`+`khm`; evaluate PaddleOCR only if justified) → AI tools (provider env + live test, otherwise `ENGINE_UNAVAILABLE`) → Audio/Video (FFmpeg with queue limits, timeouts, size caps; browser ffmpeg.wasm only for small files, decided per tool) → Business/Education document generators on the PDF generation engine. GATE 6.

### PHASE 7 — Platform features, hardening, final verification
Search, popular/recent, favorites, history, presets, batch/ZIP, API access/webhooks/scheduler **only if** scoped by the owner (they are platform features, not tools), analytics, sitemap, accessibility, performance. Full security review (§9) and the final report (§13).

---

## 4. RESEARCH PROTOCOL (Phase 2) — per category

For each of the 15 categories produce `docs/research/<category>.md` containing:
1. **Sources consulted** (URLs/official docs/repos, dated). Use official documentation, library docs, open-source repositories; compare ≥4 established platforms for that category (examples to study: iLovePDF, Smallpdf, PDF24 for PDF; TinyPNG/Squoosh/Photopea-lite for images; CyberChef/DevToys/transform.tools for developer utilities; calculator.net/omnicalculator for calculators; Ahrefs/Yoast free tools for SEO; QR Code Generator/ZXing; FFmpeg-based online converters; etc. — choose real ones you can verify).
2. **Candidate tools found**, each with: user problem, inputs/outputs, options, runtime (CLIENT/SERVER/HYBRID/EXTERNAL), library + license, self-hosted alternative, complexity, security notes, priority P0–P3.
3. **Duplicate check against the existing catalog**: for each candidate, the closest existing entry and the decision (new tool / preset / option of existing / reject) recorded in `duplicate-decisions.md`.
4. **Gaps and unique features** worth adding; browser-only vs backend vs AI vs external-API classification; batch suitability.
5. Counts: existing, added, merged, rejected, per subcategory.
Rules: do not add a tool because a competitor has it if it has no distinct user outcome; do not add tools that need external paid APIs unless marked `EXTERNAL` with a self-hosted alternative documented; tools needing outbound fetch of user-supplied URLs (site audit, link checker, header analyzer, DNS) require SSRF protection (§9) or are `BLOCKED`.
Also define **subcategories** for every category (kept small and stable) and assign every tool to exactly one main category + subcategory.

---

## 5. CONSOLIDATION MAP (decided defaults — implement unless research proves otherwise)

Legend: **E** = keep one canonical engine; **P** = preset entries (own slug/SEO, parent UI); **B** = batch mode; **H** = single home, others link.

| # | Group | Decision |
|---|---|---|
| 1 | Diff (Code Diff, JSON Diff, Text Diff) | **E** one diff engine; keep **three tool pages as presets** (different inputs/UX: code, JSON, plain text) |
| 2 | Base64 (Dev Base64 Enc/Dec; Image→Base64; Base64→Image) | **E** one codec engine; Dev tool = text/file modes; image variants = **P** |
| 3 | Bulk Image Compressor | **B** of Compress Image (remove entry) |
| 4 | Image format converters (PNG→JPG, JPG→PNG, →WebP, WebP→PNG/JPG, HEIC→JPG, SVG→PNG) | one **Image Format Converter** engine/tool; each existing page = **P** |
| 5 | AI entries mirrored in PDF groups 07/08 | **H**: PDF-input AI tools live in PDF group 08 (canonical); the AI-category pages for text-input variants stay; cross-link; no duplicate engines |
| 6 | QR Reader + Barcode Decoder | **E** one **Scanner** tool (QR + barcodes); two pages as **P** only if the intents differ in research |
| 7 | QR generator: Logo QR, WiFi, vCard, Email/SMS, Event, Bulk | one **QR Generator** engine; WiFi/vCard/Email-SMS/Event = **P** (content types); Logo = style option (remove entry); Bulk = **B** |
| 8 | JSON-LD: Schema.org Generator + FAQ Schema | one generator; FAQ Schema = **P** |
| 9 | Timezone Converter + Meeting Planner | one tool, two views; Meeting Planner = **P** |
| 10 | ISO Week + Leap Year/Day-of-Week | one **Calendar Info** tool; second page = **P** |
| 11 | Hash Generator + File Checksum + HMAC | one **Hash/MAC** engine; Hash and File Checksum and HMAC pages = **P** |
| 12 | Password Generator + API Secret Gen + UUID/ULID Gen | separate user outcomes — keep 3 tools sharing a random-secrets engine |
| 13 | Math solvers (Quadratic in Calc; Matrix, Geometry, Trigonometry, LCM/GCD in Education) | **H**: all in **Calculator Tools** under "Math"; Education keeps study-workflow tools |
| 14 | Payroll/timesheet/salary/expense/tip split | keep distinct outcomes; share calculation engines; remove only exact functional duplicates found in research |
| 15 | Legal templates (NDA in Business, Privacy Policy in Security) | **H**: one document-generator family in Business (template engine); Privacy Policy page stays in Security as **P** if search intent differs |
| 16 | GIF/frame tools (GIF→MP4/Frames, Images→GIF, Video→GIF, Frame Extractor) | one **frame/GIF engine**; homes: Image (Images→GIF), Video (Video→GIF, Frame Extractor); GIF→MP4/Frames = **P** of Video→GIF |
| 17 | Extract Audio from Video | **H**: Audio category; Video cross-links |
| 18 | PDF Password Strength Checker (#89) | **H**: remove from PDF; canonical in Security & Privacy |
| 19 | Unit converters (length, weight, temperature, area, volume, speed, data) | one **Unit Converter** engine; each existing page = **P** |
| 20 | Date calculators (difference, add/subtract, business days, duration, age) | shared date engine; keep pages as **P**/tools per research (Age Calculator stays: distinct search intent) |
| 21 | Text/SEO counters (Word & Character Counter, Social Bio Counter, Word Frequency) | one text-analysis engine; Social Bio counter = **P** |
| 22 | Minifier + Beautifier (Dev) | one tool with a mode toggle |
| 23 | Markdown↔HTML (Dev) | one bidirectional tool |

Slugs of removed/merged entries return 404. Presets keep their existing slugs where they were already public. Record every row in `duplicate-decisions.md` with the full comparison before applying.

---

## 6. ENGINE ARCHITECTURE & TECHNOLOGY

- **Runtime classes:** CLIENT (browser, lazy-loaded, Web Workers for heavy tasks), SERVER_PYTHON (worker, async jobs), JAVA_BACKEND (only for existing/required cases), AI_PROVIDER (worker AI layer, env-configured), HYBRID.
- **Shared engines (build once, reuse):** diff; codec (base64/url/html entities/escape); hashing/crypto (WebCrypto, `@noble/*` if needed); color math (OKLCH/contrast/palette); quantity/unit conversion; date/time; schema/JSON-LD; QR/barcode (e.g. `qrcode`/`zxing-wasm` — verify license/maintenance); text transforms; table/CSV/JSON/YAML/TOML conversion; PDF (pikepdf/pypdf/pdfplumber/Poppler/LibreOffice; PyMuPDF only if the AGPL decision is documented); images (Pillow/pyvips; OpenCV if needed); OCR (Tesseract); audio/video (FFmpeg); document generation (PDF engine + templates).
- **PDF engine order (Phase 5):** page ops (crop/resize/duplicate/sort/blank pages/interleave/add blank/headers-footers/page numbers) → metadata (view/edit/remove) → compress/optimize/flatten/linearize/repair/grayscale/B&W → security (permissions, encrypt/decrypt/unlock/redact true removal, hidden info) → conversions (image formats, HTML/TXT/CSV/MD/RTF/EPUB, JSON/XML) → extraction (links, annotations, attachments, bookmarks, fonts, colors, page sizes, key-value) → forms → signatures (PKI only with real libs, otherwise blocked) → comparison modes → OCR family → AI family → batch modes → advanced (PDF/A, booklet, n-up, imposition, bleed, margins, QR on PDF, portfolios).
- **Infra:** keep Docker + existing queue (Redis if already used); add Nginx/monitoring only if absent and justified; health checks per engine; per-engine timeout/CPU/memory limits; temp storage with automatic cleanup.

---

## 7. PER-TOOL SPECIFICATION (required fields in `catalog.json` / DB, generated from research)

id, code, slug, name, category, subcategory, kind, preset_of, description, detailed functionality, user problem, input types/formats, output types/formats, options (typed, validated, defaults, EN/KH labels), batch support, runtime, engine_code, libraries + licenses, external APIs, self-hosted alternative, infra needs, complexity, security notes, validation, error handling, UI notes, API notes, test plan, priority, status, SEO (title, description, keywords, canonical `/{slug}`), steps (tool-specific), limitations (only real ones), FAQs (tool-specific), related tools (published+usable only), EN + KH text (real Khmer or empty + `needs_review`, never copied English).

---

## 8. FRONTEND / ADMIN / i18n / SEO (all categories)

Same conventions as before (see PDF prompt §0): Next.js 16 rules (`AGENTS.md`), custom components, `use-router` wrapper, `useServerList`, filters constants, tables folder, page size 15, light/dark, mobile, Khmer-safe typography, `npm run i18n:check`. Public: Categories page (15 main categories), `/tools` explorer with category + (PDF) group + subcategory filters, tool search (API-side), related/popular/recent/favorites. Admin: category/subcategory/tool management, tool wizard, HTML editor + preview, bulk actions, catalog health dashboard (counts by status/engine/category, blocked reasons). Sitemap/SEO from usable tools only, canonical `/{slug}`.

---

## 9. SECURITY & PRIVACY (verify each with a test or documented manual check)

File: extension + magic bytes + MIME agreement; size/page/file-count limits (config capped by plan limits); decompression/ZIP-bomb limits; encrypted/corrupt file handling; server-generated filenames; path-traversal-safe temp dirs per job; automatic cleanup (scheduled) and cleanup on cancel/fail; per-job CPU/memory/time limits and process isolation (no shell with user input; argument arrays only; sandbox/drop privileges for FFmpeg/LibreOffice); output size caps. API: rate limiting per IP/user, auth/authz on admin and on downloads (job-owner/anonymous token), CORS allow-list, CSRF only where cookies are used, no internal paths or document content in errors/logs. External fetch (URL tools): SSRF protection (scheme allow-list, resolve+block private/loopback/link-local, redirects limited, timeouts, size caps) or tool `BLOCKED`. Client-side tools: **never send user input to the server**; no analytics of tool input. Crypto tools: only WebCrypto/vetted libraries, state limits honestly. HTML content: allow-list sanitization on save and render (already implemented; keep tests).

---

## 10. TESTING (per tool and per phase)

- Per tool: unit tests (fixtures with expected outputs), invalid/edge inputs, option combinations, batch (individual failure reporting, ZIP), size limits, failures. File tools: real sample files (normal, large-within-limit, corrupt, encrypted, wrong extension, spoofed MIME). Verify outputs by re-opening/parsing them (not just status 200).
- Per phase: `mvn -o clean test`, worker `pytest`, `npx tsc --noEmit`, `npm test`, `npm run i18n:check`, `npm run lint` (if present), `npm run build`, DB integrity SQL (counts per status/category, 0 duplicate slugs/codes, 0 orphans, every READY tool has an available engine), registry parity tests (backend ↔ worker, backend ↔ client manifest), seed idempotency (run twice), migrations on empty and populated DB (PostgreSQL + H2).
- Browser verification each gate: light/dark, EN/KH, desktop/tablet/mobile, a representative tool per engine, admin create→preview→publish→unpublish, unpublished/planned tools invisible publicly, no console errors.

---

## 11. WORKING RULES

Reuse; don't duplicate. Do not change working slugs except as decided in §5. No redirects. No commits/pushes unless the owner asks. Migrations are append-only (V18+). Keep dev start commands: backend `APP_INIT_CREATE_ADMIN=false`; tests `mvn -o clean test`; after moving/deleting Next pages `rm -rf .next/types .next/dev/types`. Never put the owner's personal data in code, seeds, logs or commands. When an owner decision is genuinely missing and changes the data model, state the assumption in the HANDOFF instead of guessing silently.

---

## 12. COMPLETION CRITERIA (whole project)

1. Every approved unique tool: COMPLETED with a passing real-input test, **or** BLOCKED with an explicit external reason (provider/key, missing license, hardware).
2. All 15 categories and (for PDF) 16 groups implemented; subcategories defined; no empty categories shown publicly.
3. Duplicates consolidated per `duplicate-decisions.md`; no duplicate slugs/codes/engines.
4. No placeholder processing; no fake success.
5. DB consistent; seeds idempotent; migrations verified on empty and populated databases.
6. Frontend and backend builds succeed; all test suites pass; security checks (§9) verified.
7. `docs/implementation/catalog.json` and `PROGRESS.md` reflect reality; documentation complete (setup, env vars incl. AI provider, engines, licenses).
8. Final report (§13) with exact counts.

---

## 13. FINAL REPORT (and every phase report)

Counts per category and status (COMPLETED / IMPLEMENTED / TESTING / IN_PROGRESS / BLOCKED / NOT_STARTED); presets vs tools vs batch modes vs platform features; blockers with reasons; tests executed with pass/fail numbers; builds; security findings (fixed/open); tools newly working this phase (name each + test); remaining work. Never round up.

---

## 14. HANDOFF FORMAT (end of every stop — one fenced block)

```
HANDOFF FOR CLAUDE REVIEW
Status: <GATE n REACHED | QUESTION | BLOCKED | DONE — ready for review>
Phase/step:
What I changed:
DB migrations / tables:
APIs:
Engines (working / unavailable + proving test):
Tools COMPLETED this phase (name + test):
Counts by status per category:
Commands run + results (mvn, pytest, tsc, npm test, i18n, lint, build):
SQL integrity results:
Browser checks done / not done:
Problems found and fixed:
Open problems / not verified / assumptions:
Decisions needed from owner:
Files to review first (≤10):
Nothing committed: yes/no
```

Begin with: read the three referenced documents, inspect the repo state, write `docs/implementation/PROGRESS.md` and an initial `catalog.json` from the database, then start **Phase 0**. Stop at GATE 0.
