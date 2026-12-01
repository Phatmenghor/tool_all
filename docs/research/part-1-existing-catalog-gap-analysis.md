# Part 1 — Existing Catalog Gap Analysis (15 categories)

Scope: what the project contains **today** (database at Flyway v17, `catalog/*.json`, worker engines, backend rules).
This is a repository audit, **not** web research. Anything marked *(hypothesis)* is a gap candidate that Part 2+ must confirm with research before it enters the catalog. No tool is added or removed by this document.

## 1. Snapshot

| Category | Entries | Client-side | Python worker | AI provider | Java | Working today |
|---|---:|---:|---:|---:|---:|---:|
| PDF Tools (198 unique + 45 archived) | 198 | 0 | 198 | 0 | 0 | **28 usable** (3 more blocked: no LibreOffice) |
| Image Tools | 25 | 8 | 17 | 0 | 0 | 0 |
| AI Tools | 30 | 0 | 6 | 24 | 0 | 0 |
| Developer Tools | 35 | 35 | 0 | 0 | 0 | 0 |
| Calculator Tools | 25 | 25 | 0 | 0 | 0 | 0 |
| SEO & Marketing Tools | 20 | 20 | 0 | 0 | 0 | 0 |
| Text Tools | 25 | 25 | 0 | 0 | 0 | 0 |
| QR & Barcode Tools | 12 | 10 | 2 | 0 | 0 | 0 |
| Audio Tools | 15 | 2 | 13 | 0 | 0 | 0 |
| Video Tools | 15 | 2 | 13 | 0 | 0 | 0 |
| Education Tools | 20 | 18 | 2 | 0 | 0 | 0 |
| Business Tools | 20 | 14 | 6 | 0 | 0 | 0 |
| Date & Time Tools | 12 | 12 | 0 | 0 | 0 | 0 |
| Security & Privacy Tools | 15 | 14 | 0 | 0 | 1 | 0 |
| Color & Design Tools | 16 | 16 | 0 | 0 | 0 | 0 |
| **Total (non-archived)** | **483** | **201** | **59 + 198 PDF** | **24** | **1** | **28** |

- 285 non-PDF entries, **all `PLANNED`, none working**: 201 `CLIENT_SIDE` (run in the browser), 59 `PYTHON_WORKER`, 24 `AI_PROVIDER`, 1 `JAVA_BACKEND`. (The Python column in the table also includes the 198 PDF tools.)
- 28 PDF tools work end to end (worker reports them available; public API lists exactly these).
- 45 archived PDF entries (31 merged into a canonical tool, 14 platform/batch entries with no base tool).

## 2. The most important finding (blocks 201 tools)

**Client-side tools cannot become usable under the current rules.**
- `CatalogServiceImpl` marks a tool usable only if `status` is usable **and** `workerClient.availableTools()[slug]` is true (line ~352). The worker only knows server engines.
- `ToolWorkspace` (the one reusable tool page) assumes *upload files → create job → download result*.
- Consequence: Developer (35), Calculator (25), SEO (20), Text (25), Date & Time (12), Color (16), most of Security/Education/QR/Business can **never** be enabled today, even if someone writes them. They also do not fit an upload workflow (they are text/number/option tools).
- Required platform work before any of those categories: (a) a **client tool runtime** (registry of browser implementations keyed by `engine_code`, loaded lazily per tool), (b) a **usability rule by strategy** — `CLIENT_SIDE` usable when `READY && enabled && published && !archived` and its frontend implementation is registered (a build-time manifest the backend can verify), (c) a **non-file tool page layout** (input panel, live output, copy/download), (d) tests for each runtime tool.
- This is the single largest architectural gap and should be Phase 0 of any "implement everything" prompt.

## 3. Other platform gaps found

1. **AI tools:** worker has an AI layer (`app/ai`: providers, contracts, service) but there is no provider/key configured in this environment and no tool wired. 24 AI entries cannot be verified without a provider; they must stay `ENGINE_UNAVAILABLE` until a provider is configured and a test calls it (or a local model is chosen).
2. **Heavy engines not installed locally:** LibreOffice (Office↔PDF, 3 blocked now, ~12 more PDF entries depend on it), OCR (Tesseract/PaddleOCR + language packs — ~25 PDF/AI/Image entries), FFmpeg (13 audio + 13 video entries), ML models (background remover, upscaler, Whisper, TTS). None can be marked ready without the engine present and a real-file test.
3. **Strategy vocabulary is inconsistent:** PDF seed uses `SERVER_PYTHON` (173 rows) and `PYTHON_WORKER` (25 rows) for the same thing; non-PDF uses `PYTHON_WORKER`. Normalize to one value.
4. **Tier/premium data is stale:** 18 tools carry `premium=true` and many `FREEMIUM/PRO/BUSINESS` tiers, although plans/pricing were removed. Decide whether these remain a simple "restricted" flag or are cleared.
5. **No per-tool content outside PDF:** the 285 non-PDF entries have no steps/FAQ/limitations/options/translations (Khmer: 0 real rows outside the PDF category; 497 placeholder rows).
6. **Admin cannot configure tools yet:** wizard, HTML editor and preview (planned for the PDF platform work) do not exist; options/steps/FAQs tables exist but the public tool page still reads `definition_json` first.
7. **Search/sitemap/UI assume usable == worker-available**, so fixing finding 2 requires touching list, detail, sitemap, related tools and job-submit rules together (a single shared `ToolUsability` rule is recommended).

## 4. Per-category audit

Legend: **K** keep · **M** merge candidate (proposed, not decided) · **X** misplaced · **D** duplicate of an entry in another category.
No decision below is applied; each needs a Part 2 comparison (feature-by-feature) before consolidation.

### 4.1 PDF Tools (243 entries, 198 unique)
Already audited in `docs/pdf-catalog-report.md`. Open items for this part:
- **D** `PDF Password Strength Checker` (#89) duplicates Security → *Password Entropy & Strength Checker* in function (a PDF-specific variant has no PDF-specific behaviour). Candidate: remove from PDF or make it a link/option.
- **D** AI-category entries that duplicate PDF Group 08/07: *AI PDF Summarizer* ≈ #128, *Chat with PDF* ≈ #127, *OCR Scanned PDF to Searchable PDF* ≈ #103/#104, *AI Quiz Generator* ≈ #134 (input differs: text vs PDF), *AI Flashcard Generator* ≈ #142, *AI Document Classifier* ≈ #144, *AI Contract Clause Reviewer* ≈ #143, *AI Invoice & Receipt Extractor* ≈ #123/#124, *AI Translator* ≈ #129.
- **X** Group 13/16 platform features are archived correctly (not tools).

### 4.2 Image Tools (25)
- **M** *Bulk Image Compressor* → batch mode of *Compress Image* (batch is a mode, not a tool).
- **M** Format pairs *PNG to JPG*, *JPG to PNG*, *Image to WebP*, *WebP to PNG/JPG*, *HEIC to JPG*, *SVG to PNG* → candidates for one **Image Format Converter** with input/output options; decision depends on whether per-format landing pages are wanted for SEO (they can be option presets rather than separate tools).
- **D** *Image to Base64* / *Base64 to Image* vs Developer → *Base64 Encoder / Decoder* (same transform, different input type). Needs decision: one tool with file/text modes, or two.
- **D** *Extract Dominant Colors from Image* lives in Color & Design but is an image-analysis tool (keep one canonical entry).
- *(hypothesis)* gaps: image to PDF is PDF-side; background blur, photo editor, meme maker, GIF editor, image converter for AVIF/TIFF/BMP, color picker from image, image compare, image OCR (in AI as *OCR Image to Text*).
- 8 client-side vs 17 worker: the worker has no image engine yet (Pillow/pyvips) — none ready.

### 4.3 AI Tools (30)
- 9 entries overlap PDF Group 08/07 (see 4.1). AI Tools should hold **non-PDF** AI tools; PDF-input AI tools should be canonical in PDF Group 08 (or the AI entry should be the canonical one and the PDF group should link to it). One canonical home must be chosen per tool.
- **X** *AI Audio Transcription*, *AI Text-to-Speech* are audio tools using AI; keep one home (AI) and cross-link from Audio.
- **X/D** *AI SEO Title & Meta Generator* vs SEO *Meta Tag Generator* / *Headline Analyzer* — different (AI generation vs manual builder), keep both but link.
- **D** *AI Regex Generator* vs Dev *Regex Tester*; *AI SQL Query Generator* vs Dev *SQL Formatter*; *AI Code Explainer* — complementary, not duplicates.
- 24 provider-dependent entries cannot be completed without a configured provider; 6 python (OCR, background removal, upscaling, Whisper, TTS) need ML models.

### 4.4 Developer Tools (35, all client-side)
- **M** *Code Diff Checker* + *JSON Diff Viewer* + Text *Text Diff & Compare* → one diff engine, up to three presentations. Decide one tool with modes or three tools sharing the engine.
- **M** *Markdown to HTML Converter* + *HTML to Markdown Converter* → bidirectional pair (already done for JSON↔YAML/CSV; make consistent).
- **M** *HTML / CSS / JS Minifier* + *Beautifier* → single tool with a mode toggle (consistent with JSON Formatter).
- **X** *CSS Grid & Flexbox Playground* (slug `css-layout-generator`) belongs with Color & Design CSS generators (gradient, box-shadow, border-radius, glassmorphism); the Dev/Color split of CSS tools is inconsistent.
- **D** *Base64 Encoder / Decoder* vs Image Base64 tools (see 4.2).
- **D** *Query String to JSON Parser* vs *URL Encoder/Decoder*: different, keep.
- *(hypothesis)* gaps: Hash/Checksum (in Security), YAML validator, JSON Schema validator/generator, JSON path tester, diff for YAML, timestamp (in Date & Time), CSS/JS playgrounds, cURL builder, Docker/compose helpers, .gitignore generator, MIME type lookup, IP tools, DNS (needs backend), HTTP header analyzer (SSRF risk).

### 4.5 Calculator Tools (25, all client-side)
- **X** *Quadratic Equation Solver* is in Calculator while *Matrix*, *Geometry*, *Trigonometry*, *LCM/GCD* are in Education → one home for math solvers.
- **D** *Salary & Hourly Wage* vs Business *Payroll & Overtime* vs *Timesheet & Billable Hours*; *Tip & Bill Split* vs Business *Expense Split & Reimbursement Sheet*; *Aspect Ratio & Screen Size* vs Video resize.
- **M** Unit converters (*Length, Weight, Temperature, Area, Volume, Speed, Data Storage*) → candidates for one **Unit Converter** with a quantity selector; keep separate only if per-unit SEO pages are wanted (then implement as presets of one engine).
- *(hypothesis)* gaps: currency converter (needs rate source: external API), age/date calculators (in Date & Time), tax by country, GST/VAT variants, pregnancy/due date, body fat, investment/ROI (in Business), time-value of money, probability, number sequences, scientific unit chains.

### 4.6 SEO & Marketing (20, all client-side)
- **M** *FAQ Schema Generator* ⊂ *Schema.org JSON-LD Generator* (FAQPage is a JSON-LD type) → candidate merge.
- **M/D** *Headline & Title Length Checker* + *Google SERP Snippet Simulator* + *Meta Tag Generator* overlap in title/description checking.
- **D** *Social Media Bio & Character Counter* vs Text *Word & Character Counter*.
- **X** *Email SPF/DKIM/DMARC Record Builder* is DNS/email-security; fits Security & Privacy or Developer.
- *(hypothesis)* gaps requiring backend/SSRF care: site audit, broken link checker, page speed, backlink checks, SERP rank — these need external fetch and must not be built without SSRF protection or external APIs.

### 4.7 Text Tools (25, all client-side)
- **M/D** *Text Diff & Compare* (see 4.4); *Find & Replace (Regex)* vs Dev *Regex Tester*; *Strip HTML Tags* vs Dev HTML tools; *Markdown Table Generator* vs Dev Markdown; *Word Frequency Counter* vs *Word & Character Counter* (one analyzer with views?).
- *(hypothesis)* gaps: plagiarism checker (external API only), text-to-speech (browser API), speech-to-text (browser API), slug/title/sentence case (inside Case Converter), text statistics, readability (in SEO).

### 4.8 QR & Barcode (12)
- **M** *Custom Logo QR Designer* is a style option of *QR Code Generator*; *WiFi / vCard / Email & SMS / Event* are QR **content types** (could be one generator with a type selector or separate landing pages as presets).
- **M** *QR Code Reader* + *Barcode Decoder* → one **Scanner** (same decoding library handles both; the first is client-side, the second marked Python).
- **M** *Bulk QR Code Generator (CSV→ZIP)* = batch mode of the generator.
- *(hypothesis)* gaps: Code 39/ITF/DataMatrix/PDF417/Aztec generators (one barcode generator with symbology option, not many tools), QR with image frame, QR statistics (needs backend/dynamic QR — treat as platform feature).

### 4.9 Audio Tools (15) and 4.10 Video Tools (15)
- All 26 server tools need **FFmpeg** (not installed) plus job queue limits; browser alternatives exist (ffmpeg.wasm) for small files — an explicit client/server decision per tool is needed.
- **D** *Extract Audio from Video* (Audio) vs Video category; keep one canonical home.
- **D** *Video to GIF* / *GIF to MP4 / Frames* (Image) / *Images to GIF* (Image) / *Video Thumbnail & Frame Extractor*: five GIF/frame tools across two categories → one frame/GIF engine, decide homes.
- **M** *Audio Trimmer*, *Ringtone Maker* overlap; *Compress Audio* and *Compress Video* are compression modes of converters (decide per outcome).
- *(hypothesis)* gaps: video/audio to text (in AI), mix/overlay audio, fade in/out, silence remover, voice changer, video stabilizer (heavy), video cropper, picture-in-picture, subtitle burner (present), MKV/AVI remux.

### 4.11 Education (20) and 4.12 Business (20)
- **X** Math solvers (Matrix, Geometry, Trigonometry, LCM/GCD) vs Calculator (see 4.5).
- **D** *Flashcard Deck Maker* (manual) vs AI Flashcard Generator (keep both; share the deck component).
- **X** *Cornell Notes PDF Template*, Business *NDA & Basic Agreement Template PDF*, *Invoice/Receipt/Quote*, *Business Card Layout*, *Expense Sheet* are **document generators**; they share one PDF-generation engine and should be treated as a family (and do not belong in the PDF category). *Business Card Maker* may fit Color & Design.
- **D** *Privacy Policy Template Generator* (Security) vs *NDA Template* (Business): same family (legal templates) in two categories.
- *(hypothesis)* gaps: resume builder is under AI; timesheet/ invoice number generators; loan amortization table (calculator), tax-ID format validators.

### 4.13 Date & Time (12, all client-side)
- **M** *World Timezone Converter* + *Meeting Time Planner Across Timezones* (planner is a multi-city view of the converter).
- **M** *ISO 8601 Week Number & Calendar Tool* + *Leap Year & Day-of-Week Lookup* → one "calendar info" tool.
- **M** *Date Difference*, *Add/Subtract Days*, *Business Days*, *Time Duration* → candidates for fewer tools with modes; *Age Calculator* is a special case of date difference but is a high-intent search page (keep as preset).
- Timers: *Countdown*, *Stopwatch*, Education *Pomodoro* (three timers, one engine; keep separate outcomes).

### 4.14 Security & Privacy (15)
- **D/M** *Hash Generator* + *File Checksum Verifier* (text vs file input) + *HMAC Generator* → one family; *Strong Password Generator* + *API Secret & Token Generator* + *UUID/ULID Generator* (Dev) overlap in random-secret generation.
- **D** *PII Text Redactor* (text) vs PDF *Redact PDF* (#86) — different inputs; link them.
- **D** *Privacy Policy Template Generator* (see Business).
- **X** *Bcrypt Hash Verifier* is the only `JAVA_BACKEND` tool: bcrypt can run in the browser or Java; choose one (privacy argues for the browser).
- Care: encryption tools must not claim anything beyond what WebCrypto/AES-GCM provides; no tool may upload secrets to the server.

### 4.15 Color & Design (16, all client-side)
- **X** CSS generators here vs *CSS Grid & Flexbox Playground* in Dev (see 4.4).
- **D** *Extract Dominant Colors from Image* vs Image category (see 4.2).
- **M** *Color Palette Generator* + *Color Shade & Tint Scale* + *Dark Mode Token Pair* + *Tailwind Color Matcher* overlap partially in palette generation.
- *(hypothesis)* gaps: image to palette is present; font pairing, icon/SVG tools, mockup tools, gradient from image — verify in Part 2.

## 5. Cross-category duplicate / consolidation candidates (for Part 2 decisions)

| Group | Entries (category) | Proposed treatment (not applied) |
|---|---|---|
| Diff | Code Diff (Dev), JSON Diff (Dev), Text Diff (Text) | one engine; decide 1 tool with modes vs 3 pages |
| Base64 | Base64 Enc/Dec (Dev), Image↔Base64 (Image) | one tool with text/file modes or keep image variants as presets |
| Compression batch | Bulk Image Compressor (Image) | batch mode of Compress Image |
| Image format conversion | 6 one-direction converters (Image) | one converter with presets |
| AI PDF | 9 AI entries mirrored in PDF group 08/07 | one canonical home per tool; others link |
| Scanner | QR Reader + Barcode Decoder (QR) | one scanner |
| QR generator | Logo QR, WiFi, vCard, Email/SMS, Event, Bulk | one generator (types/styles/batch as options) |
| JSON-LD | Schema.org Generator + FAQ Schema (SEO) | one generator with type selector |
| Timezone | Converter + Meeting Planner (Date & Time) | one tool, two views |
| Calendar info | ISO Week + Leap/Day-of-Week | one tool |
| Hash family | Hash, File Checksum, HMAC (Security) | one family tool with modes |
| Random secrets | Password Gen, API Secret Gen, UUID Gen | keep separate or one "Generator"; decide |
| Math solvers | Quadratic (Calc) + Matrix/Geometry/Trig/LCM (Edu) | one category home |
| Payroll/time/expense | Salary (Calc), Payroll+Timesheet (Biz), Expense Split (Biz), Tip Split (Calc) | decide overlap per function |
| Legal templates | NDA (Biz), Privacy Policy (Security) | same document-generator family |
| GIF/frames | GIF→MP4/Frames, Images→GIF (Image), Video→GIF, Frame Extractor (Video) | one frame/GIF engine, decide homes |
| Audio extraction | Extract Audio from Video (Audio) vs Video | one home |
| Password checker | PDF Password Strength Checker (#89) vs Security checker | remove or alias one |

Each row needs the feature-by-feature comparison and decision record required by the no-duplicate policy; Part 2 will produce those with research evidence.

## 6. Implementation status summary (what is real)

- Working: 28 PDF tools (22 original + pdf-to-png, png-to-pdf, extract-pdf-text, remove-pdf-metadata, reverse-pdf-pages, convert-pdf-to-grayscale).
- Blocked by missing software: 3 Office→PDF tools (LibreOffice).
- Everything else: planned, no implementation, including all 285 non-PDF entries.
- Not a status: entries that exist in the database and in navigation seeds are not tools until an engine passes a real-file test.

## 7. Recommended order of work (feeds the final Antigravity prompt)

0. **Platform runtime for non-file and client-side tools** (finding 2): shared usability rule, client tool registry, non-file tool page, test harness. Without it the other 201 tools cannot ship.
1. Finish PDF platform items already in flight (admin wizard, HTML editor, preview, browser QA).
2. **Client-side categories** first (Developer, Text, Calculator, Date & Time, Color, SEO, Security, QR, Education): no server software needed, fastest to verify by unit tests; this alone raises working tools from 28 to a few hundred.
3. **Image** engine (Pillow/pyvips) then **PDF phase 2/3** (LibreOffice in the worker image).
4. **OCR** engine, then **AI** (provider decision), then **Audio/Video** (FFmpeg + queue/limits).
5. Business document generators on top of the PDF generation engine.

## 8. Open questions for the owner (needed before Part 2 decisions)

1. Should per-format/per-type landing pages (e.g. PNG→JPG, WiFi QR, Age Calculator) exist as **separate tools** for SEO, or as **presets of one tool**? This decides most merge candidates above.
2. Is a configured AI provider (or a local model) available, and which? Without it the 24 AI tools stay blocked.
3. Is installing LibreOffice, Tesseract and FFmpeg in the worker image acceptable (licenses, image size)?
4. Should `premium`/tier flags on 18 tools be cleared now that plans/pricing are gone?
5. Redirects: the owner decided against them; the research brief mentions aliases — confirm that consolidated slugs should return 404 (or serve the canonical page without a redirect).

## 9. Not covered yet (Parts 2+)

Web research per category (competitor tools, libraries, licenses), new-tool discovery, per-tool specifications, architecture/infra, security spec, testing strategy, catalog artifacts, and the final Antigravity prompt. Gap hypotheses above are unverified until researched.
