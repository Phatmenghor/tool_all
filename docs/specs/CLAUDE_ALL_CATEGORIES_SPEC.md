# ShadowTools — Full Category Research & Claude Developer Prompts (Tasks R – AH)

**Prepared by:** Team Leader (Research, Architecture, QA & Live/Docker Verification)  
**Developer:** Claude  
**Baseline:** `14` active categories, `484` READY tools, `483` server engines (Flyway `V1`–`V27`).

---

## 0. How to Use This Pack

Send **one Task at a time** (or 1–2 closely related Tasks) to Claude by pasting:
1. The **Global Rules & Docker Contract** (Section 1), plus
2. The specific **Task R – AH** block (Section 3).

After Claude finishes and returns its **Task Report**, paste the report back to the Team Leader for full-stack testing, review, and live/Docker deployment.

---

## 1. Global Rules & Docker Contract (Include with Every Task)

```text
GLOBAL RULES FOR ALL TASKS (Read Carefully):
1. Do NOT modify Flyway migrations V1–V27 or any of the existing 484 tools across categories 1–14.
2. Zero duplication: never recreate any existing tool slug or functionality from categories 1–14 (e.g., color-tools, calculator-tools, unit-conversion-tools, developer-tools, image-tools, pdf-tools, file-archive-tools, qr-barcode-tools, date-time-tools, random-generator-tools, font-typography-tools).
3. Pure local execution: NO AI models, NO external network/HTTP/DNS/ping calls.
4. Docker & Security compatibility (`shadowtools-worker` runs with `read_only: true`, `tmpfs: /tmp`, `no-new-privileges:true`, `cap_drop: ALL`):
   - Write temporary files ONLY inside `ctx.work_dir` or `/tmp` (never inside `/app` or source directories).
   - Validate every uploaded file's magic bytes AND extension, enforce upload size/pixel/page/duration caps, and return HTTP 422 via `to_422` with clear error codes on invalid inputs.
   - All no-file tools MUST be added to `NO_FILE_TOOLS` in `app/tools/__init__.py`; all file-upload tools MUST NOT be in `NO_FILE_TOOLS`.
   - For Audio & Video tasks (Tasks AG & AH): update `shadowtools-worker/Dockerfile` to install `ffmpeg` (`apt-get install -y --no-install-recommends ffmpeg`) and `requirements.txt` if needed; never shell out with `shell=True`, always use `subprocess.run([...], shell=False, timeout=...)` with sanitized paths.
5. Full-stack integration for every category:
   - **Worker (`shadowtools-worker`):** modular `<prefix>_common.py` + domain modules, registered in `app/tools/__init__.py`, static security test (no network/AI imports), comprehensive `tests/test_all_<prefix>_engines.py`, and update existing registry count assertions in all `tests/test_all_*_engines.py` + `tests/test_api_security.py`.
   - **Backend (`shadowtools-backend`):** `scripts/gen_<prefix>_catalog.py`, `src/main/resources/catalog/<slug>.json`, `CatalogSyncService.java` (CategorySeed, `syncRegistryTools` call, `removeLegacyCategories` parameter & keep list, SEO block), `EngineRegistry.java` (`Family.<NAME>` + all slugs), and update `CatalogApiTest`, `JobApiTest`, `PdfPlatformSecurityTest`, `WorkerStubs`.
   - **Frontend (`shadowtools-frontend`):** `src/lib/<prefix>-tools.ts`, `src/__tests__/<prefix>-tools.test.tsx`, `category-icon.tsx` (wire the new Lucide icon), `tool-visual.ts`, `tool-guide.ts`, `result-panel.tsx` (if custom preview/table/SVG/PNG/PDF rendering helps), full `en.json` + `kh.json` translations (`npm run i18n:check` must pass), and category `seo_description` <= 400 chars.
6. Verification & Report:
   - Run targeted worker pytest + registry tests, frontend `tsc --noEmit`, `vitest`, `i18n:check`, and `next build` (and `mvn -o clean test` if Maven is available).
   - Return a structured Task Report: before/after totals, every new tool + verified test cases, all files created/modified, security checks, and any environment notes.
```

---

## 2. Category Consolidation Map (26 Requested -> 17 Net-New Categories)

| Sort | ID | Slug | EN Name | KH Name | Icon | Status / Source |
|---|---|---|---|---|---|---|
| 15 | `cat_gif` | `gif-animation-tools` | GIF & Animation Tools | ឧបករណ៍ GIF និងចលនា | `Film` | Ready now (`Pillow`, `opencv`, `numpy`) |
| 16 | `cat_seo` | `seo-website-tools` | SEO & Website Management Tools | ឧបករណ៍ SEO និងគេហទំព័រ | `Globe` | Ready now (merges Web & SEO, `bs4`/`lxml`) |
| 17 | `cat_security` | `security-privacy-tools` | Security & Privacy Tools | ឧបករណ៍សុវត្ថិភាព និងឯកជនភាព | `ShieldCheck` | Ready now (`cryptography`) |
| 18 | `cat_charts` | `data-visualization-tools` | Data Visualization & Chart Tools | ឧបករណ៍ក្រាហ្វិកទិន្នន័យ | `BarChart3` | Ready now (`Pillow`, `CairoSVG`, `numpy`) |
| 19 | `cat_social` | `social-media-tools` | Social Media Tools | ឧបករណ៍បណ្តាញសង្គម | `Share2` | Ready now (`Pillow`, stdlib) |
| 20 | `cat_accounting` | `accounting-invoicing-tools` | Accounting & Invoicing Tools | ឧបករណ៍គណនេយ្យ និងវិក្កយបត្រ | `Receipt` | Ready now (`fpdf2`, `openpyxl`, `decimal`) |
| 21 | `cat_business` | `business-ecommerce-tools` | Business & E-Commerce Tools | ឧបករណ៍អាជីវកម្ម និងពាណិជ្ជកម្ម | `Store` | Ready now (merges Business + Shopping) |
| 22 | `cat_print` | `printing-scanning-tools` | Printing & Scanning Tools | ឧបករណ៍បោះពុម្ព និងស្កេន | `Printer` | Ready now (`Pillow`, `opencv`, `pymupdf`, `fpdf2`) |
| 23 | `cat_project` | `project-productivity-tools` | Project & Productivity Tools | ឧបករណ៍គម្រោង និងផលិតភាព | `Kanban` | Ready now (merges Productivity + Project) |
| 24 | `cat_edu` | `education-career-forms-tools` | Education, Career & Forms Tools | ឧបករណ៍អប់រំ ការងារ និងទម្រង់ | `GraduationCap` | Ready now (merges Education, Career, Forms) |
| 25 | `cat_geo` | `location-geography-tools` | Location & Geography Tools | ឧបករណ៍ទីតាំង និងភូមិសាស្ត្រ | `MapPin` | Ready now (`math`, `json`, `xml`) |
| 26 | `cat_realestate` | `real-estate-tools` | Real Estate Tools | ឧបករណ៍អចលនទ្រព្យ | `Building2` | Ready now (`decimal`) |
| 27 | `cat_science` | `engineering-science-tools` | Engineering & Science Tools | ឧបករណ៍វិស្វកម្ម និងវិទ្យាសាស្ត្រ | `Atom` | Ready now (`decimal`, `math`) |
| 28 | `cat_health` | `health-fitness-tools` | Health & Fitness Tools | ឧបករណ៍សុខភាព និងកាយសម្បទា | `HeartPulse` | Ready now (`decimal`, `math`) |
| 29 | `cat_cooking` | `cooking-recipe-tools` | Cooking & Recipe Tools | ឧបករណ៍ធ្វើម្ហូប និងរូបមន្ត | `Utensils` | Ready now (`decimal`, `fractions`) |
| 30 | `cat_audio` | `audio-tools` | Audio Tools | ឧបករណ៍សំឡេង | `Music` | Requires `ffmpeg` in Docker/worker |
| 31 | `cat_video` | `video-tools` | Video Tools | ឧបករណ៍វីដេអូ | `Video` | Requires `ffmpeg` in Docker/worker |

> **Skipped as duplicates / unsafe offline:** `Color & Design Utilities` (already `cat_color` + `cat_image`), `Finance Tools` (already in `cat_calc` + `cat_accounting`), `Education & Mathematics` (already in `cat_calc`), `Network Tools` (offline CIDR/IP/MAC/HTTP already exist; live `ping`/`DNS`/`traceroute` require external network).

---

## 3. Ready-to-Copy Prompts for Claude

### Task R — Category 15: GIF & Animation Tools (`cat_gif`, 16 tools)
```text
Task R — Add Category 15: GIF & Animation Tools (`cat_gif` / `gif-animation-tools`, sortOrder 15, icon `Film`, EN "GIF & Animation Tools", KH "ឧបករណ៍ GIF និងចលនា").
Libraries: Pillow, opencv-python-headless, numpy (already installed). No ffmpeg needed.
Cap frames (e.g. max 300 frames) and pixel dimensions (max 2048px, max 4M px/frame). Validate GIF/WebP/PNG/JPG magic bytes.

Tools (16):
1. gif-maker-from-images (upload 2–60 PNG/JPG/WebP -> animated GIF with fps, loop, resize, crossfade)
2. animated-webp-maker (upload 2–60 PNG/JPG/WebP -> lossless/lossy animated WebP)
3. gif-optimizer-compressor (reduce colors 16–256, frame-diff optimization, size before/after report)
4. gif-resizer-cropper (resize/crop animated GIF preserving all frame durations & disposal)
5. gif-frame-extractor (extract all or selected frames as PNGs inside a ZIP + frame count/durations)
6. gif-speed-fps-changer (0.25x–4x speed multiplier or target FPS, preserving loop count)
7. gif-reverse-boomerang-maker (reverse frames or ping-pong boomerang loop)
8. gif-rotate-flip-editor (90/180/270 rotate, horizontal/vertical flip across all frames)
9. gif-loop-delay-editor (set loop count 0=infinite..100, per-frame or uniform ms delay)
10. gif-to-sprite-sheet (pack animated GIF frames into a grid PNG sprite sheet + JSON frame map)
11. sprite-sheet-to-gif (slice uniform grid PNG/WebP sprite sheet into animated GIF)
12. gif-text-watermark-overlay (overlay caption/watermark text across all GIF frames)
13. gif-color-palette-reducer (quantize GIF to 8/16/32/64/128/256 colors with Floyd-Steinberg toggle)
14. animated-loading-spinner-generator (no-file: generate customizable spinner/pulse/bar GIF + CSS preview)
15. animated-text-banner-gif-maker (no-file: scrolling/typing/fade text banner GIF with font size & colors)
16. gif-metadata-frame-inspector (inspect dimensions, frame count, total duration, FPS, loop, palette sizes)
```

---

### Task S — Category 16: SEO & Website Management Tools (`cat_seo`, 16 tools)
```text
Task S — Add Category 16: SEO & Website Management Tools (`cat_seo` / `seo-website-tools`, sortOrder 16, icon `Globe`, EN "SEO & Website Management Tools", KH "ឧបករណ៍ SEO និងគេហទំព័រ").
Libraries: Python stdlib, beautifulsoup4, lxml. Pure local (NO network requests). Do NOT duplicate `meta-tag-generator` or `slug-generator` (already in cat_dev).

Tools (16):
1. xml-sitemap-generator (URLs + changefreq + priority + lastmod -> valid sitemap.xml + stats)
2. xml-sitemap-validator (validate pasted sitemap.xml syntax, URL count <=50k, protocol, duplicates)
3. robots-txt-generator (presets WordPress/Next.js/Disallow-AI + custom User-agent/Allow/Disallow/Sitemap)
4. robots-txt-path-tester (test pasted robots.txt rules against a list of URL paths and user-agents)
5. open-graph-twitter-card-generator (generate og:* and twitter:* meta tags + social card preview data)
6. json-ld-schema-generator (structured data JSON-LD for Article, Product, FAQPage, LocalBusiness, Organization)
7. serp-snippet-pixel-previewer (measure title & meta description pixel width ~600px/920px & truncation check)
8. keyword-density-ngram-analyzer (1-word, 2-word, 3-word phrase frequency, density %, stopword filter)
9. canonical-hreflang-tag-generator (generate `<link rel="canonical">` and multi-locale `hreflang` tags)
10. html-heading-structure-auditor (parse pasted HTML: H1–H6 hierarchy, missing/multiple H1, outline tree)
11. html-link-extractor-auditor (parse pasted HTML: internal/external/nofollow/missing-anchor links)
12. html-image-alt-auditor (parse pasted HTML: missing alt, empty alt, lazy-load & dimensions check)
13. redirect-rules-generator (CSV/list of old->new URLs -> Apache `.htaccess`, Nginx, Vercel, Netlify redirects)
14. utm-campaign-url-builder (base URL + source/medium/campaign/term/content + batch generator + parser)
15. security-txt-generator (RFC 9116 `security.txt` generator with Contact, Expires, Encryption, Canonical)
16. ads-txt-app-ads-generator (validate & format `ads.txt` / `app-ads.txt` lines with duplicate/syntax check)
```

---

### Task T — Category 17: Security & Privacy Tools (`cat_security`, 14 tools)
```text
Task T — Add Category 17: Security & Privacy Tools (`cat_security` / `security-privacy-tools`, sortOrder 17, icon `ShieldCheck`, EN "Security & Privacy Tools", KH "ឧបករណ៍សុវត្ថិភាព និងឯកជនភាព").
Libraries: cryptography (already installed), Python stdlib (`secrets`, `hmac`, `hashlib`, `re`).
Do NOT duplicate `hash-generator`, `hmac-generator`, `password-generator`, `password-strength-analyzer`, `rsa-keypair-generator`, `x509-certificate-decoder`, `file-hash-generator`, `file-checksum-verifier`.

Tools (14):
1. aes-gcm-text-encryptor (AES-256-GCM + PBKDF2-HMAC-SHA256 authenticated encryption/decryption of text)
2. encrypted-file-vault (password-encrypt/decrypt uploaded file using AES-256-GCM + magic header)
3. pbkdf2-scrypt-password-hasher (generate & verify salted PBKDF2-SHA256 and scrypt hashes)
4. ssh-keypair-generator (generate Ed25519 / RSA SSH keypair + OpenSSH public key + SHA256 fingerprint)
5. ssh-public-key-inspector (inspect OpenSSH public key type, bit length, comment, SHA256 & MD5 fingerprints)
6. csr-generator-decoder (generate PKCS#10 CSR + private key, or decode pasted PEM CSR details)
7. totp-2fa-authenticator-helper (generate Base32 TOTP secret, `otpauth://` URI, and current/next 6/8-digit codes)
8. csp-header-builder (build strict Content-Security-Policy header with directives + warnings on `unsafe-inline`)
9. cors-policy-header-generator (generate CORS headers for Express/Spring/Nginx + preflight validation)
10. pii-secret-redactor (detect & mask emails, phones, credit cards (Luhn), SSNs, AWS/GitHub/JWT tokens)
11. api-key-leak-scanner (scan pasted text/env/config for high-entropy secrets & known key prefixes)
12. sri-subresource-integrity-generator (compute `sha256-`/`sha384-`/`sha512-` SRI hash + `<script>`/`<link>` tag for pasted code or uploaded file)
13. pem-der-certificate-converter (convert PEM <-> DER certificate/key and inspect chain summary)
14. password-entropy-crack-time-calculator (calculate exact charset entropy bits & offline/online crack-time estimates)
```

---

### Task U — Category 18: Data Visualization & Chart Tools (`cat_charts`, 14 tools)
```text
Task U — Add Category 18: Data Visualization & Chart Tools (`cat_charts` / `data-visualization-tools`, sortOrder 18, icon `BarChart3`, EN "Data Visualization & Chart Tools", KH "ឧបករណ៍ក្រាហ្វិកទិន្នន័យ").
Libraries: CairoSVG, Pillow, numpy, stdlib `csv`/`json`. Render crisp vector SVG and high-DPI PNG charts (choose `svg` or `png` output).

Tools (14):
1. bar-chart-generator (vertical/horizontal/grouped/stacked bar chart from CSV/JSON)
2. line-area-chart-generator (multi-series line & shaded area chart with markers & grid)
3. pie-donut-chart-generator (pie or donut chart with percentages, legend, custom palette)
4. scatter-bubble-plot-generator (X/Y scatter or X/Y/Size bubble plot with optional linear trendline)
5. histogram-distribution-chart (auto or custom bin count histogram + mean/median markers)
6. box-whisker-plot-generator (min/Q1/median/Q3/max box plot across multiple groups)
7. radar-spider-chart-generator (multi-axis polygon radar chart for comparing 1–5 profiles)
8. heatmap-matrix-chart-generator (2D numeric matrix heatmap with color scale & cell labels)
9. funnel-chart-generator (conversion funnel stages with step-to-step drop-off %)
10. gauge-kpi-meter-generator (semi-circular/arc KPI gauge with target threshold zones)
11. gantt-timeline-chart-generator (tasks with start/end dates & status colors -> SVG/PNG Gantt chart)
12. sparkline-svg-generator (compact inline SVG sparklines: line, bar, win/loss)
13. kpi-summary-card-generator (generate branded PNG/SVG metric card with delta badge)
14. csv-quick-chart-recommender (inspect pasted CSV/JSON columns and auto-generate the best-fit chart + summary stats)
```

---

### Task V — Category 19: Social Media Tools (`cat_social`, 14 tools)
```text
Task V — Add Category 19: Social Media Tools (`cat_social` / `social-media-tools`, sortOrder 19, icon `Share2`, EN "Social Media Tools", KH "ឧបករណ៍បណ្តាញសង្គម").
Libraries: Pillow, Python stdlib. Do NOT duplicate `extract-hashtags-mentions` (cat_text).

Tools (14):
1. social-post-image-resizer (upload image -> crop/pad to exact IG Square/Portrait, Story/Reel, YouTube Thumb, X, LinkedIn, FB Cover presets)
2. social-carousel-image-splitter (split wide panoramic image into seamless 2–10 IG/LinkedIn carousel slides in ZIP)
3. instagram-grid-splitter (split image into 3×1, 3×2, 3×3, 3×4 tiles in ZIP)
4. youtube-thumbnail-safe-zone-previewer (overlay timestamp & mobile crop safe-zone guides on uploaded thumbnail PNG)
5. social-bio-caption-formatter (clean spacing, invisible line-break preservation for IG/TikTok, bullet/divider styles)
6. social-character-truncation-checker (check text length & exact "See more" fold cutoff across X, IG, TikTok, LinkedIn, YouTube, FB)
7. hashtag-cleaner-grouper (deduplicate, normalize `#CamelCase`, strip banned/spam chars, split into 30-tag sets)
8. social-thread-splitter (split long article/post into numbered X/Threads posts respecting 280/500 char & URL rules)
9. youtube-chapter-timestamp-formatter (validate & format `00:00 Intro` timestamps, sort, check minimum 3 chapters & 10s spacing)
10. social-handle-availability-formatter (generate clean handle variations & check platform length/character rules)
11. podcast-episode-show-notes-formatter (format timestamps, guest links, takeaways into clean YouTube/Spotify/RSS markdown)
12. link-in-bio-static-html-generator (generate a single self-contained responsive Link-in-Bio HTML page)
13. og-social-share-preview-card-maker (generate 1200×630 PNG social share banner with title, subtitle, brand color)
14. social-engagement-rate-calculator (compute ER by reach, impressions, followers, CPM, CPE, ROAS)
```

---

### Task W — Category 20: Accounting & Invoicing Tools (`cat_accounting`, 14 tools)
```text
Task W — Add Category 20: Accounting & Invoicing Tools (`cat_accounting` / `accounting-invoicing-tools`, sortOrder 20, icon `Receipt`, EN "Accounting & Invoicing Tools", KH "ឧបករណ៍គណនេយ្យ និងវិក្កយបត្រ").
Libraries: fpdf2, openpyxl, Python `decimal`. Do NOT duplicate `sales-tax-vat-calculator`, `profit-margin-markup-calculator`, `discount-calculator` (cat_calc).

Tools (14):
1. pdf-invoice-generator (branded PDF invoice with line items, tax, discount, currency, payment terms, notes)
2. pdf-receipt-generator (clean PDF payment receipt with receipt #, payer, method, itemized breakdown)
3. credit-note-pdf-generator (PDF credit memo / refund note referencing original invoice)
4. expense-ledger-csv-summarizer (upload/paste CSV expenses -> category totals, monthly breakdown, Excel/JSON summary)
5. asset-depreciation-calculator (Straight-Line, Double Declining Balance, Sum-of-Years'-Digits schedule table)
6. accounts-receivable-aging-analyzer (CSV of invoices + due dates -> 0–30, 31–60, 61–90, 90+ days aging buckets)
7. break-even-unit-economics-calculator (fixed costs, variable cost, price -> break-even units, revenue, contribution margin)
8. net-to-gross-tax-reverse-calculator (reverse-calculate pre-tax base from tax-inclusive total + withholding tax)
9. payroll-deduction-net-pay-calculator (gross pay, tax brackets, social security/pension, overtime -> net pay & employer cost)
10. commission-tiered-payout-calculator (flat or tiered sales commission brackets -> payout breakdown)
11. cash-flow-runway-burn-rate-calculator (cash balance, monthly burn, revenue growth -> runway months & zero-cash date)
12. bank-reconciliation-matcher (compare two CSV/lists of statement vs book transactions -> matched, missing, amount diffs)
13. double-entry-journal-validator (validate CSV/JSON debits = credits per entry & trial balance summary)
14. petty-cash-voucher-pdf-generator (printable PDF petty cash voucher / reimbursement slip)
```

---

### Task X — Category 21: Business & E-Commerce Tools (`cat_business`, 14 tools)
```text
Task X — Add Category 21: Business & E-Commerce Tools (`cat_business` / `business-ecommerce-tools`, sortOrder 21, icon `Store`, EN "Business & E-Commerce Tools", KH "ឧបករណ៍អាជីវកម្ម និងពាណិជ្ជកម្ម").
Libraries: fpdf2, Python `decimal`, stdlib. Combines Business + Shopping/E-Commerce without duplicating `cat_calc`.

Tools (14):
1. quotation-estimate-pdf-generator (PDF business quote/estimate with validity date, itemized table, T&C)
2. purchase-order-pdf-generator (PDF Purchase Order with vendor, ship-to, SKU, qty, unit price)
3. packing-slip-pdf-generator (PDF warehouse packing slip without prices or with SKU/qty/weight)
4. sku-batch-code-generator (generate structured SKU / lot / batch codes from category, attributes, sequence)
5. inventory-reorder-eoq-calculator (EOQ, safety stock, reorder point from demand, lead time, holding/order cost)
6. abc-inventory-classifier (CSV of SKUs + unit cost + annual qty -> Pareto A/B/C classification)
7. marketplace-fee-profit-calculator (price, COGS, shipping, platform % + fixed fee, ad spend -> net profit & ROAS target)
8. shipping-dimensional-weight-calculator (L×W×H cm/in -> volumetric weight vs actual weight for DHL/FedEx/UPS/Air)
9. unit-price-comparator (compare multiple pack sizes/prices -> normalized cost per g/kg/ml/L/piece & best value)
10. tiered-bulk-discount-table-generator (generate quantity break pricing tiers & margin check per tier)
11. customer-ltv-cac-payback-calculator (ARPU, gross margin, churn -> LTV, LTV:CAC ratio, payback months)
12. subscription-mrr-arr-churn-calculator (MRR, ARR, net dollar retention, NRR/GRR projections)
13. shopping-budget-split-planner (item list with tax/shipping/currency -> budget remaining & per-person/category split)
14. warranty-return-policy-generator (structured e-commerce return/refund/warranty policy Markdown/HTML)
```

---

### Task Y — Category 22: Printing & Scanning Tools (`cat_print`, 12 tools)
```text
Task Y — Add Category 22: Printing & Scanning Tools (`cat_print` / `printing-scanning-tools`, sortOrder 22, icon `Printer`, EN "Printing & Scanning Tools", KH "ឧបករណ៍បោះពុម្ព និងស្កេន").
Libraries: Pillow, opencv-python-headless, pymupdf, fpdf2. Do NOT duplicate `paper-size-converter`, `qr/barcode-label-sheet-generator`, `pdf-booklet-maker`, `n-up-pdf`.

Tools (12):
1. id-passport-photo-sheet-maker (upload portrait -> crop to 2×2 in / 35×45 mm / 4×6 cm and tile onto 4×6 or A4 print sheet PNG/PDF)
2. address-shipping-label-sheet-pdf (CSV/lines of addresses -> Avery-style multi-up A4/Letter PDF label sheet)
3. scan-cleanup-whiteboard-enhancer (opencv adaptive threshold, shadow removal, contrast boost for scanned pages/whiteboards)
4. scan-auto-deskew-straightener (detect text/page angle via opencv & deskew scanned image)
5. poster-tiling-page-splitter (split high-res image across 2×2 / 3×3 / NxM A4 or Letter PDF pages with overlap & cut guides)
6. print-bleed-crop-marks-pdf (add configurable bleed margin & corner crop marks around uploaded image/PDF for print)
7. print-dpi-resolution-checker (check uploaded image/PDF dimensions against target print size in cm/in at 150/300/600 DPI)
8. flashcard-printable-grid-pdf (CSV/pairs of front/back text -> double-sided A4/Letter printable flashcard PDF)
9. name-badge-tent-card-pdf (list of names/titles -> printable conference badges or folded table tent cards PDF)
10. printable-graph-lined-dot-grid-pdf (generate custom ruled, dot-grid, isometric, Cornell-note, or graph PDF pages)
11. duplex-page-order-calculator (compute exact front/back page sequence for manual duplex or booklet printing)
12. ink-toner-coverage-estimator (estimate CMYK + black ink % coverage per page from uploaded image/PDF)
```

---

### Task Z — Category 23: Project & Productivity Tools (`cat_project`, 14 tools)
```text
Task Z — Add Category 23: Project & Productivity Tools (`cat_project` / `project-productivity-tools`, sortOrder 23, icon `Kanban`, EN "Project & Productivity Tools", KH "ឧបករណ៍គម្រោង និងផលិតភាព").
Libraries: fpdf2, Pillow, CairoSVG, stdlib. Do NOT duplicate `working-days-calculator`, `pay-period-schedule-generator`, `work-schedule-block-builder` (cat_time).

Tools (14):
1. timesheet-billable-hours-generator (daily/weekly log -> regular/overtime hours, billable total, CSV/PDF timesheet)
2. project-milestone-deadline-planner (start date + tasks with durations/dependencies -> critical path & milestone dates)
3. sprint-velocity-capacity-planner (team members, PTO days, focus factor, past velocities -> sprint capacity)
4. raci-responsibility-matrix-builder (tasks × roles R/A/C/I validation + Markdown/HTML/CSV table)
5. pert-three-point-estimator (optimistic/most-likely/pessimistic -> expected duration, SD, 95% confidence range)
6. meeting-agenda-minutes-formatter (structured agenda/notes/decisions/action items -> clean Markdown & PDF)
7. eisenhower-task-prioritizer (tasks with urgency/importance scores -> 4-quadrant prioritized plan)
8. habit-tracker-printable-pdf (custom habits × month/week -> printable A4/Letter PDF tracker grid)
9. daily-weekly-planner-pdf (custom time blocks, top-3 goals, notes -> printable planner PDF)
10. okr-goal-progress-calculator (objectives & weighted key results -> overall % progress & status)
11. checklist-markdown-to-printable-pdf (nested checklist text -> clean printable PDF with checkboxes)
12. team-standup-report-formatter (yesterday/today/blockers per member -> Slack/Markdown digest)
13. risk-matrix-score-calculator (risks with likelihood × impact -> severity score, sorted register, SVG/PNG 5×5 matrix)
14. decision-weighted-scoring-matrix (options × weighted criteria -> ranked score table)
```

---

### Task AA — Category 24: Education, Career & Forms Tools (`cat_edu`, 16 tools)
```text
Task AA — Add Category 24: Education, Career & Forms Tools (`cat_edu` / `education-career-forms-tools`, sortOrder 24, icon `GraduationCap`, EN "Education, Career & Forms Tools", KH "ឧបករណ៍អប់រំ ការងារ និងទម្រង់").
Libraries: fpdf2, python-docx, stdlib. Do NOT duplicate `gpa-grade-calculator` (cat_calc) or `flashcard-printable-grid-pdf` (cat_print).

Tools (16):
1. citation-reference-generator (book/article/website fields -> APA 7, MLA 9, Chicago, IEEE, Harvard, BibTeX)
2. bibtex-formatter-converter (parse/clean BibTeX entries and format into APA/MLA/IEEE/JSON)
3. quiz-exam-randomizer-pdf (questions + choices -> shuffled exam versions A/B/C PDF + separate answer key PDF)
4. anki-flashcard-csv-tsv-builder (Q&A text/CSV -> Anki/Quizlet-ready TSV + study stats)
5. study-schedule-exam-planner (subjects, exam dates, daily hours, difficulty weights -> balanced study timetable)
6. weighted-final-grade-needed-calculator (current grades, weights, target % -> exact score needed on final exam)
7. reading-time-comprehension-planner (word count / book pages + WPM -> reading schedule & sessions)
8. ats-resume-cv-pdf-builder (structured contact, summary, experience, education, skills -> clean ATS-friendly PDF/DOCX)
9. cover-letter-generator (role, company, highlights, tone -> formatted cover letter text + PDF)
10. work-experience-tenure-calculator (overlapping/non-overlapping job date ranges -> exact total years/months/days)
11. job-application-tracker-csv-builder (parse/summarize applications by stage, response rate, follow-up dates)
12. star-interview-answer-builder (Situation/Task/Action/Result inputs -> polished interview story + word/time check)
13. printable-survey-questionnaire-pdf (title, sections, MCQ/Likert/open questions -> clean printable PDF form)
14. html-feedback-form-generator (field schema -> accessible, responsive HTML+CSS form snippet)
15. certificate-of-completion-pdf-maker (recipient, course, date, issuer, border style -> printable PDF certificate)
16. rubric-grading-sheet-generator (criteria × performance levels + weights -> Markdown/HTML/PDF rubric)
```

---

### Task AB — Category 25: Location & Geography Tools (`cat_geo`, 12 tools)
```text
Task AB — Add Category 25: Location & Geography Tools (`cat_geo` / `location-geography-tools`, sortOrder 25, icon `MapPin`, EN "Location & Geography Tools", KH "ឧបករណ៍ទីតាំង និងភូមិសាស្ត្រ").
Libraries: Python stdlib (`math`, `json`, `xml.etree.ElementTree`, `defusedxml`). Pure offline math. Do NOT duplicate `geo-location-qr-generator`.

Tools (12):
1. coordinate-format-converter (Decimal Degrees <-> DMS <-> DDM <-> UTM <-> Open Location Code / Plus Code)
2. geodesic-distance-bearing-calculator (Haversine & Vincenty distance in km/mi/nmi + initial/final compass bearing)
3. gps-polygon-area-perimeter-calculator (list of lat/lon vertices -> geodesic area in m²/ha/km²/acres & perimeter)
4. geographic-midpoint-bounding-box (list of coordinates -> geographic center, centroid, min/max bounding box)
5. destination-point-bearing-calculator (start lat/lon + bearing + distance -> destination coordinates)
6. gpx-kml-geojson-converter (convert between GPX, KML, and GeoJSON safely using `defusedxml`)
7. gpx-track-stats-analyzer (parse GPX/KML -> total distance, elevation gain/loss, min/max/avg speed, duration)
8. geojson-validator-simplifier (validate GeoJSON FeatureCollection, count geometries, Douglas-Peucker simplify)
9. magnetic-sun-azimuth-solar-noon-helper (lat/lon + date -> solar noon, sun elevation/azimuth, shadow ratio)
10. great-circle-flight-path-points (origin & destination coords -> N intermediate great-circle waypoints)
11. antipode-point-calculator (lat/lon -> exact opposite point on Earth)
12. batch-coordinate-parser-cleaner (messy coordinate lines in mixed formats -> normalized Decimal Degrees CSV/JSON)
```

---

### Task AC — Category 26: Real Estate Tools (`cat_realestate`, 12 tools)
```text
Task AC — Add Category 26: Real Estate Tools (`cat_realestate` / `real-estate-tools`, sortOrder 26, icon `Building2`, EN "Real Estate Tools", KH "ឧបករណ៍អចលនទ្រព្យ").
Libraries: Python `decimal`, stdlib. Do NOT duplicate `mortgage-calculator` (cat_calc).

Tools (12):
1. rental-yield-cap-rate-calculator (property price, monthly rent, vacancy %, operating expenses -> gross/net yield, cap rate, NOI)
2. property-cash-flow-roi-calculator (down payment, loan, rent, taxes, HOA, maintenance -> cash-on-cash ROI, DSCR, 1%/50% rules)
3. rent-vs-buy-comparison-calculator (home price, appreciation, rent growth, investment return, years -> break-even year & net wealth diff)
4. mortgage-refinance-break-even-calculator (current balance/rate vs new rate/closing costs -> monthly savings & break-even months)
5. extra-mortgage-payment-payoff-calculator (extra monthly/annual/lump-sum payments -> years saved & interest saved)
6. home-affordability-dti-calculator (income, monthly debts, down payment, rate, front/back-end DTI -> max home price)
7. land-floor-price-per-area-calculator (price + area in sqm/sqft/acres/hectares -> normalized price per unit + total cost)
8. house-flip-arv-mao-calculator (ARV, rehab cost, holding/selling costs, 70% rule -> Maximum Allowable Offer & profit)
9. commercial-nnn-lease-escalator-calculator (base rent/sqft, annual % escalation, NNN expenses -> multi-year lease schedule)
10. security-deposit-prorated-rent-calculator (monthly rent, move-in/out dates, actual days -> exact prorated rent)
11. closing-cost-transfer-tax-estimator (price, loan %, origination/title/escrow/transfer tax % -> buyer/seller closing sheet)
12. room-square-footage-paint-flooring-estimator (room dimensions minus doors/windows -> net area, paint liters, tile/flooring boxes + waste %)
```

---

### Task AD — Category 27: Engineering & Science Tools (`cat_science`, 16 tools)
```text
Task AD — Add Category 27: Engineering & Science Tools (`cat_science` / `engineering-science-tools`, sortOrder 27, icon `Atom`, EN "Engineering & Science Tools", KH "ឧបករណ៍វិស្វកម្ម និងវិទ្យាសាស្ត្រ").
Libraries: Python `decimal`, `math`, `numpy`. Do NOT duplicate `unit-conversion-tools`.

Tools (16):
1. ohms-law-electrical-power-calculator (solve V, I, R, P from any two inputs + AC 1-phase/3-phase kVA/kW/PF)
2. resistor-color-code-smd-decoder (4/5/6-band color code <-> Ohms + tolerance/tempco, plus 3/4-digit & EIA-96 SMD codes)
3. voltage-divider-led-resistor-calculator (Vin/Vout/R1/R2 divider + LED series resistor wattage & E12/E24 nearest standard value)
4. rc-rl-lc-filter-frequency-calculator (cutoff frequency, time constant tau, resonant frequency, Q-factor)
5. wire-gauge-awg-voltage-drop-calculator (AWG <-> mm², ampacity, DC/AC voltage drop % over cable length)
6. battery-runtime-solar-sizing-calculator (Wh/Ah load, inverter efficiency, DoD, sun hours -> battery & solar panel sizing)
7. capacitor-series-parallel-reactance-calculator (series/parallel C/R/L equivalent + capacitive/inductive reactance at frequency)
8. physics-kinematics-projectile-calculator (SUVAT equations + projectile range, max height, flight time)
9. ideal-gas-law-calculator (PV = nRT solver for any missing variable across atm/kPa/bar, L/m³, K/C)
10. chemistry-molarity-dilution-calculator (M = mol/L, mass from molarity & MW, C1V1 = C2V2 dilution solver)
11. molar-mass-formula-parser (parse chemical formula e.g. `Ca(OH)2`, `CuSO4·5H2O` -> exact molar mass & % composition)
12. ph-poh-buffer-henderson-calculator (pH, pOH, [H+], [OH-], strong acid/base & Henderson-Hasselbalch buffer pH)
13. radioactive-half-life-decay-calculator (N0, t, t1/2 -> remaining amount, activity, decay constant)
14. gear-ratio-pulley-rpm-torque-calculator (teeth/diameters -> ratio, output RPM, output torque, belt length)
15. fluid-reynolds-pipe-flow-calculator (velocity, diameter, viscosity -> Reynolds number & laminar/transitional/turbulent regime)
16. decibel-rf-link-budget-calculator (dBm <-> mW/W, FSPL free-space path loss by distance & GHz, link margin)
```

---

### Task AE — Category 28: Health & Fitness Tools (`cat_health`, 12 tools)
```text
Task AE — Add Category 28: Health & Fitness Tools (`cat_health` / `health-fitness-tools`, sortOrder 28, icon `HeartPulse`, EN "Health & Fitness Tools", KH "ឧបករណ៍សុខភាព និងកាយសម្បទា").
Libraries: Python `decimal`, `math`. Do NOT duplicate `bmi-calculator`, `bmr-calorie-calculator`, `body-fat-calculator` (cat_calc).

Tools (12):
1. macro-nutrient-split-calculator (calories + goal cut/maintain/bulk -> protein/carbs/fat grams & % per meal)
2. running-pace-split-race-predictor (distance + time <-> min/km & min/mi pace, Riegel race time predictions 5K/10K/HM/M)
3. heart-rate-training-zones-calculator (age & resting HR -> Karvonen 5-zone bpm ranges)
4. one-rep-max-strength-calculator (weight & reps -> Epley/Brzycki 1RM + 50%–95% training load table)
5. daily-water-hydration-calculator (weight, activity minutes, climate -> daily ml/L/oz & bottle schedule)
6. ideal-body-weight-lean-mass-calculator (height & sex -> Devine, Robinson, Miller, Hamwi IBW + Boer/James LBM)
7. waist-to-hip-height-ratio-calculator (waist, hip, height -> WHR, WHtR & risk category)
8. vo2-max-fitness-estimator (Cooper 12-min run, Rockport walk, or resting/max HR -> VO2 max & fitness percentile)
9. calories-burned-activity-calculator (MET table for 30+ activities × weight × duration -> kcal burned)
10. pregnancy-due-date-trimester-calculator (LMP, conception, or IVF transfer date -> EDD, gestational week, milestones)
11. sleep-debt-caffeine-half-life-calculator (caffeine intake times/mg -> remaining mg at bedtime + weekly sleep debt)
12. blood-pressure-map-pp-classifier (systolic/diastolic -> Mean Arterial Pressure, Pulse Pressure, AHA category)
```

---

### Task AF — Category 29: Cooking & Recipe Tools (`cat_cooking`, 12 tools)
```text
Task AF — Add Category 29: Cooking & Recipe Tools (`cat_cooking` / `cooking-recipe-tools`, sortOrder 29, icon `Utensils`, EN "Cooking & Recipe Tools", KH "ឧបករណ៍ធ្វើម្ហូប និងរូបមន្ត").
Libraries: Python `decimal`, `fractions`, `re`. Do NOT duplicate `cooking-measurement-converter` or `temperature-converter` (cat_unit).

Tools (12):
1. recipe-serving-scaler (parse multi-line ingredient list with fractions e.g. `1 1/2 cups flour` -> scale from X to Y servings cleanly)
2. bakers-percentage-dough-calculator (flour weight = 100% <-> water hydration %, salt %, yeast %, levain %, total dough weight)
3. baking-pan-size-converter (round/square/rectangular/bundt pan dimensions -> area/volume scale factor & adjusted bake time)
4. sourdough-hydration-levain-calculator (starter hydration + flour/water ratios -> true total hydration % & inoculation %)
5. coffee-brew-ratio-calculator (coffee g <-> water ml/g for Pour-Over, Espresso, French Press, AeroPress, Cold Brew)
6. pizza-dough-ball-calculator (number of balls, weight per ball, hydration, salt, yeast -> exact gram breakdown)
7. meat-roast-cooking-time-calculator (cut/type, weight kg/lb, oven temp, doneness -> time & target internal temp)
8. brine-cure-salt-ratio-calculator (water/meat weight + target % salinity -> exact salt & sugar grams)
9. ingredient-substitution-finder (curated baking/cooking swaps e.g. buttermilk, eggs, butter, cornstarch with exact ratios)
10. recipe-cost-per-serving-calculator (ingredient pack price/qty vs recipe qty -> total cost & cost per portion)
11. food-nutrition-macro-per-serving-calculator (sum ingredient macros/calories -> per-serving nutrition facts table)
12. oven-convection-air-fryer-converter (conventional oven temp/time <-> fan/convection & air fryer adjustments)
```

---

### Task AG — Category 30: Audio Tools (`cat_audio`, 14 tools — Docker `ffmpeg`)
```text
Task AG — Add Category 30: Audio Tools (`cat_audio` / `audio-tools`, sortOrder 30, icon `Music`, EN "Audio Tools", KH "ឧបករណ៍សំឡេង").
Docker / System Prerequisite:
- Add `ffmpeg` to `shadowtools-worker/Dockerfile` (`apt-get install -y --no-install-recommends libcairo2 fonts-dejavu-core tzdata ffmpeg`).
- Run `ffmpeg` / `ffprobe` via `subprocess.run(..., shell=False, timeout=120)` writing ONLY to `ctx.work_dir` / `/tmp` (compatible with Docker `read_only: true`).
- Validate audio magic bytes/extensions (`.mp3`, `.wav`, `.flac`, `.ogg`, `.m4a`, `.aac`, `.opus`, `.wma`), cap duration/size cleanly. In tests, skip gracefully ONLY if `ffmpeg` binary is missing on host, and include synthetic WAV tests that always run.

Tools (14):
1. audio-format-converter (convert MP3, WAV, FLAC, OGG, M4A/AAC, OPUS with bitrate & sample-rate options)
2. audio-trimmer-cutter (trim start–end timestamp with optional fade-in/fade-out)
3. audio-merger-joiner (concatenate 2–20 audio files with optional crossfade)
4. audio-compressor-size-reducer (reduce bitrate/channels/sample rate -> target size or preset)
5. audio-volume-normalizer-booster (gain dB adjustment or EBU R128 loudness normalization)
6. audio-speed-pitch-changer (0.5x–2x tempo change with/without pitch preservation)
7. audio-reverse-loop-maker (reverse audio or repeat N times cleanly)
8. audio-silence-trimmer-splitter (detect & trim leading/trailing/internal silence)
9. audio-fade-in-out-editor (apply smooth fade-in and fade-out durations)
10. audio-channel-mono-stereo-converter (stereo <-> mono, swap/extract L/R channel)
11. audio-ringtone-maker (trim <=40s clip with fade -> M4R/MP3/OGG)
12. audio-waveform-spectrogram-image-generator (render crisp PNG waveform or spectrogram using ffmpeg/Pillow/numpy)
13. audio-metadata-tag-editor (view/edit ID3/Vorbis/MP4 title, artist, album, year, genre, comment)
14. audio-inspector-ffprobe (inspect codec, bitrate, sample rate, channels, duration, loudness stats)
```

---

### Task AH — Category 31: Video Tools (`cat_video`, 14 tools — Docker `ffmpeg`)
```text
Task AH — Add Category 31: Video Tools (`cat_video` / `video-tools`, sortOrder 31, icon `Video`, EN "Video Tools", KH "ឧបករណ៍វីដេអូ").
Docker / System Prerequisite:
- Uses `ffmpeg` / `ffprobe` from `shadowtools-worker/Dockerfile`.
- Strict `subprocess.run(..., shell=False, timeout=180)`, `ctx.work_dir` only (`read_only: true` Docker safe), cap max resolution/duration/file size, validate container via `ffprobe`.

Tools (14):
1. video-format-converter (convert MP4, WebM, MOV, MKV, AVI with H.264/VP9/AAC presets)
2. video-compressor-target-size (CRF or 2-pass target MB compression for Discord/WhatsApp/Email/Web)
3. video-trimmer-cutter (cut start–end timestamps with fast stream-copy or accurate re-encode)
4. video-merger-concatenator (merge 2–10 clips normalized to matching resolution/FPS)
5. video-resizer-aspect-ratio-cropper (scale 1080p/720p/480p or crop/pad to 16:9, 9:16, 1:1, 4:5)
6. video-to-audio-extractor (extract audio track as MP3, WAV, FLAC, M4A, or OGG)
7. video-mute-remove-audio (strip audio track cleanly without re-encoding video)
8. video-replace-add-audio-track (replace or mix background audio track into video)
9. video-to-gif-converter (high-quality 2-pass `palettegen`+`paletteuse` animated GIF from video clip)
10. video-frame-thumbnail-extractor (extract frame at timestamp or N evenly spaced frames as PNG/JPG/ZIP)
11. video-speed-changer (0.25x–4x video + audio speed adjustment)
12. video-rotate-flip-editor (90/180/270 rotate, horizontal/vertical mirror)
13. video-watermark-text-overlay (burn PNG logo or text caption at chosen corner/opacity)
14. video-metadata-inspector-stripper (inspect streams/codec/FPS/bitrate via ffprobe, or strip metadata tags)
```
