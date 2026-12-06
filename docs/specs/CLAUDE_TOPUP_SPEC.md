# ShadowTools — Top-Up Specification: 109 Common Tools (Categories 15–31)

**Prepared by:** Team Leader (Research, Architecture, QA & Live/Docker Verification)  
**Developer:** Claude  
**Baseline:** `31` active categories, `720` READY tools, `719` server engines (Flyway `V1`–`V27`).  
**Target After Top-Up:** `31` active categories, **`829` READY tools**, **`828` server engines** (`+109` net-new common tools: Video = 25, all other Categories 15–31 = 20 each).

---

## Global Rules & Docker Contract
1. **Do NOT modify Flyway migrations V1–V27** or any of the existing **720** tools.
2. **Zero duplication:** never recreate any existing slug or functionality from Categories 1–31.
3. **Pure local execution:** NO AI models, NO external network/HTTP/DNS/ping calls.
4. **Docker `read_only: true` + `tmpfs: /tmp` compatibility:** use `tempfile.TemporaryDirectory()` (never write inside `/app`). Validate magic bytes + extensions, return HTTP 422 (`to_422`) on invalid inputs, and register `xkit` tools cleanly (`NO_FILE_TOOLS` updated automatically via `XK_NO_FILE`).
5. **Audio / Video (`ffmpeg`):** use `av_common.py` (`subprocess.run(..., shell=False, timeout=...)`), guard `ffmpeg`-dependent tests with `@needs_ffmpeg`, and use minimal valid headers (`_DUMMY_MP4`, synthetic WAV) for option/select validation tests so tests pass even when `ffmpeg` is absent on the host.
6. **Full-stack parity:**
   - **Worker:** add tools to existing `app/tools/*_tools.py` modules, add tests in `tests/test_all_*_engines.py`, and update registry counts (`719 -> 828`) in all `tests/test_all_*_engines.py` + `tests/test_api_security.py`.
   - **Backend:** regenerate `catalog/<slug>.json` via `scripts/gen_*_catalog.py` (or `gen_xcat_catalog.py`), add all 109 slugs to `EngineRegistry.java` (`ENGINES`), and update test counts in `CatalogApiTest`, `JobApiTest`, `PdfPlatformSecurityTest`, `WorkerStubs`.
   - **Frontend:** update `src/lib/*-tools.ts`, `tool-visual.ts`, `tool-guide.ts`, `en.json`, `kh.json` (`npm run i18n:check` must pass), and tests.

---

## All 109 Net-New Common Tools by Category

### 15. `cat_gif` (`gif-animation-tools`): 16 -> 20 (+4)
1. `gif-background-remover` — Remove solid/chroma-key background color from animated GIF into transparency.
2. `gif-crop-circle-rounded` — Crop animated GIF into a circle or rounded-corner frame.
3. `gif-border-frame-adder` — Add configurable solid/rounded border padding around every frame.
4. `apng-to-gif-converter` — Convert animated PNG (`.apng`) to `.gif` or `.gif` to `.apng`.

### 16. `cat_seo` (`seo-website-tools`): 16 -> 20 (+4)
1. `http-security-headers-checker` — Audit pasted HTTP response headers (HSTS, CSP, X-Frame-Options, Referrer-Policy, Permissions-Policy).
2. `cookie-set-cookie-parser` — Parse & audit `Set-Cookie` attributes (`HttpOnly`, `Secure`, `SameSite`, `Max-Age`, `Domain`).
3. `manifest-webmanifest-generator` — Generate PWA `manifest.webmanifest` JSON + `<link rel="manifest">` + icon sizes.
4. `rss-atom-feed-generator` — Generate valid RSS 2.0 or Atom XML feed from item entries.

### 17. `cat_security` (`security-privacy-tools`): 14 -> 20 (+6)
1. `hkdf-key-derivation-tool` — Derive cryptographic keys via HKDF-SHA256 / HKDF-SHA512 (`cryptography`).
2. `fernet-token-encryptor-decryptor` — Encrypt, decrypt, and inspect timestamped Fernet tokens (`cryptography.fernet`).
3. `ed25519-x25519-keypair-generator` — Generate Ed25519 signing or X25519 key-exchange pairs (PEM + hex/base64).
4. `jwt-signature-verifier` — Verify signed HS256/HS512/RS256/ES256 JWT tokens against secret or PEM public key (`cryptography`/stdlib).
5. `random-recovery-codes-generator` — Generate 2FA backup recovery code batches + SHA-256 hash list.
6. `zero-width-steganography-detector` — Detect, highlight, and strip hidden zero-width Unicode chars & homoglyphs.

### 18. `cat_charts` (`data-visualization-tools`): 14 -> 20 (+6)
1. `waterfall-chart-generator` — Bridge/waterfall chart for revenue/profit/budget deltas (SVG/PNG).
2. `treemap-chart-generator` — Proportional nested rectangle treemap from CSV/JSON (SVG/PNG).
3. `stacked-area-100-chart-generator` — 100% normalized stacked area/bar composition chart (SVG/PNG).
4. `candlestick-ohlc-chart-generator` — OHLC / candlestick price chart from CSV (SVG/PNG).
5. `dot-plot-lollipop-chart-generator` — Horizontal lollipop / dumbbell comparison chart (SVG/PNG).
6. `word-cloud-frequency-svg-generator` — Proportional word cloud from pasted text or word-weight CSV (SVG/PNG).

### 19. `cat_social` (`social-media-tools`): 14 -> 20 (+6)
1. `social-poll-question-card-maker` — Generate branded PNG poll/quote card for Stories/X/LinkedIn.
2. `youtube-title-description-previewer` — Check YouTube 100-char title, 70-char mobile cutoff & description fold.
3. `tiktok-reel-safe-zone-overlay` — Overlay TikTok/Reels UI buttons & caption safe-zones on 9:16 image.
4. `linkedin-post-hook-formatter` — Format 210-char "see more" hook preview + clean Unicode bold/italic styles.
5. `whatsapp-telegram-link-generator` — Build `wa.me` / `t.me` click-to-chat URLs with pre-filled encoded message.
6. `social-content-calendar-csv-generator` — Generate weekly/30-day multi-platform posting schedule CSV/Markdown.

### 20. `cat_accounting` (`accounting-invoicing-tools`): 14 -> 20 (+6)
1. `balance-sheet-summary-generator` — Assets, liabilities, equity -> Balance Sheet JSON/PDF & debt-to-equity ratio.
2. `profit-loss-income-statement-pdf` — Revenue, COGS, OpEx, tax -> P&L Income Statement PDF + margin ratios.
3. `loan-amortization-schedule-csv` — Full month-by-month amortization schedule CSV + total interest summary.
4. `vat-gst-return-summary-calculator` — Sales output VAT vs purchase input VAT -> net VAT payable/refundable.
5. `currency-exchange-gain-loss-calculator` — Invoice rate vs settlement rate -> realized FX gain/loss.
6. `retained-earnings-statement-calculator` — Beginning RE + net income - dividends -> ending retained earnings.

### 21. `cat_business` (`business-ecommerce-tools`): 14 -> 20 (+6)
1. `proforma-invoice-pdf-generator` — International trade Proforma Invoice PDF with HS code, Incoterms, currency.
2. `delivery-note-challan-pdf-generator` — Printable Delivery Note / Goods Received PDF with signature blocks.
3. `safety-stock-service-level-calculator` — Demand std-dev, lead time, Z-score (90%–99.9%) -> safety stock & ROP.
4. `dropshipping-landed-cost-calculator` — Unit cost + freight + customs duty % + VAT + packaging -> landed unit cost.
5. `bundle-pricing-margin-calculator` — Combine SKUs + bundle discount -> blended COGS & margin.
6. `customer-churn-cohort-retention-calculator` — Cohort retention table -> monthly retention % & average lifespan.

### 22. `cat_print` (`printing-scanning-tools`): 12 -> 20 (+8)
1. `business-card-sheet-pdf-maker` — Tile 10-up 3.5×2 in or 85×55 mm business cards onto A4/Letter PDF with cut marks.
2. `photo-contact-sheet-pdf-maker` — Labeled thumbnail contact sheet PDF from multiple uploaded images.
3. `poster-banner-margin-calculator` — Viewing distance, minimum readable font pt, and required print DPI.
4. `paper-weight-gsm-caliper-converter` — Convert GSM <-> lb Cover/Text/Bond & estimate stack thickness.
5. `envelope-address-layout-pdf` — Printable DL / C5 / #10 envelope PDF with sender & recipient blocks.
6. `receipt-thermal-58mm-80mm-preview` — Render 58mm/80mm thermal receipt PNG/PDF preview.
7. `book-spine-width-calculator` — Page count + paper GSM/caliper + cover stock -> exact spine width mm/in.
8. `mirror-flip-iron-on-print-pdf` — Mirror-flip image/PDF horizontally for heat-transfer printing.

### 23. `cat_project` (`project-productivity-tools`): 14 -> 20 (+6)
1. `pomodoro-session-log-calculator` — Tasks + estimated Pomodoros + break lengths -> focus blocks & finish time.
2. `kanban-wip-limit-throughput-calculator` — WIP, cycle time, throughput -> Little's Law lead-time & bottleneck check.
3. `meeting-cost-calculator` — Attendees × hourly rates × duration -> meeting cost & annual run-rate.
4. `story-point-velocity-forecaster` — Historical sprint points -> min/avg/max sprints remaining for backlog.
5. `retrospective-action-board-formatter` — Start/Stop/Continue or Mad/Sad/Glad -> clean Markdown/PDF retro summary.
6. `swot-analysis-matrix-pdf` — Strengths, Weaknesses, Opportunities, Threats -> formatted 2×2 SWOT PDF/Markdown.

### 24. `cat_edu` (`education-career-forms-tools`): 16 -> 20 (+4)
1. `lesson-plan-template-pdf-generator` — Objectives, materials, timeline, assessment -> printable Lesson Plan PDF.
2. `attendance-sheet-printable-pdf` — Student roster + dates -> printable A4/Letter attendance grid PDF.
3. `word-bank-matching-worksheet-pdf` — Term/definition pairs -> shuffled printable worksheet + answer key PDF.
4. `salary-negotiation-counter-offer-calculator` — Base, bonus, equity, benefits -> total compensation & counter-offer breakdown.

### 25. `cat_geo` (`location-geography-tools`): 12 -> 20 (+8)
1. `geohash-encoder-decoder` — Encode lat/lon <-> Geohash (precision 1–12) + bounding box & 8 neighbors.
2. `country-capital-timezone-lookup` — Offline dataset of countries: ISO2/ISO3, capital, continent, currency, calling code, timezone.
3. `sunrise-sunset-golden-hour-calculator` — Lat/lon + date -> civil/nautical/astronomical twilight, golden hour, day length.
4. `map-scale-ground-distance-calculator` — Map scale `1:50000` + cm/in -> ground distance km/mi & tile meters/px.
5. `elevation-slope-grade-calculator` — Horizontal distance + elevation gain -> slope %, degrees angle, 1:N gradient.
6. `geojson-bounding-box-centroid-extractor` — GeoJSON -> feature count, bbox `[minLon, minLat, maxLon, maxLat]`, centroid.
7. `nautical-knots-distance-eta-calculator` — Nautical miles, speed in knots, current/wind -> ETA & fuel burn.
8. `dms-batch-coordinate-validator` — Validate & normalize messy DMS/DDM/DD lines and flag out-of-range coords.

### 26. `cat_realestate` (`real-estate-tools`): 12 -> 20 (+8)
1. `brrrr-strategy-calculator` — Buy, Rehab, Rent, Refinance, Repeat -> cash left in deal & monthly cashflow.
2. `airbnb-short-term-rental-calculator` — Nightly rate, occupancy %, cleaning/platform fees -> net STR income.
3. `property-management-fee-calculator` — Monthly rent, % management, leasing/renewal fees -> net owner payout.
4. `hoa-condo-special-assessment-splitter` — Total assessment + unit %/sqft -> per-unit cost & monthly payment.
5. `home-equity-heloc-calculator` — Home value, mortgage balance, max LTV -> available HELOC & payment.
6. `earnest-money-escrow-timeline-helper` — Contract date + inspection/financing/closing days -> contingency dates.
7. `concrete-tile-drywall-material-estimator` — Room/slab dimensions -> drywall sheets, concrete m³/bags, or tile boxes + waste %.
8. `lease-renewal-rent-increase-calculator` — Current rent, %/cap increase, concession months -> effective monthly rent.

### 27. `cat_science` (`engineering-science-tools`): 16 -> 20 (+4)
1. `transformer-turns-ratio-calculator` — Primary/secondary turns, voltage, current -> step-up/down ratio & VA.
2. `three-phase-power-factor-correction-calculator` — kW, existing PF -> target PF -> required kVAR capacitor bank.
3. `torque-horsepower-rpm-calculator` — Solve Torque, Power (HP/kW), and RPM from any two.
4. `stoichiometry-limiting-reactant-calculator` — Reactant masses + molar masses + coefficients -> limiting reagent & theoretical yield.

### 28. `cat_health` (`health-fitness-tools`): 12 -> 20 (+8)
1. `tdee-daily-calorie-goal-calculator` — Weight, height, age, sex, activity -> TDEE + cut/maintain/bulk kcal.
2. `protein-intake-goal-calculator` — Weight + goal -> daily protein grams & per-meal target.
3. `cycling-power-watts-ftp-zones-calculator` — FTP watts & weight -> 7 Coggan power zones & W/kg.
4. `swim-pace-css-split-calculator` — 400m & 200m test times -> Critical Swim Speed per 100m & training splits.
5. `blood-alcohol-bac-estimator` — Drinks, ABV, volume, weight, sex, hours -> Widmark BAC estimate & hours to 0.00.
6. `body-surface-area-bsa-calculator` — Height & weight -> Mosteller, DuBois, Haycock BSA in m².
7. `target-steps-distance-calories-converter` — Steps <-> km/mi by stride/height + estimated kcal burned.
8. `sleep-efficiency-schedule-analyzer` — Bedtime, wake time, awakenings -> sleep efficiency % & total sleep duration.

### 29. `cat_cooking` (`cooking-recipe-tools`): 12 -> 20 (+8)
1. `yeast-fresh-active-instant-converter` — Convert Fresh/Cake, Active Dry, and Instant yeast + temp check.
2. `butter-oil-cup-stick-gram-converter` — US sticks <-> tbsp <-> cups <-> grams for butter, oil, shortening.
3. `sugar-sweetener-conversion-calculator` — White/brown/powdered sugar, honey, maple syrup, stevia ratios.
4. `pasta-rice-dry-to-cooked-calculator` — Dry weight/cups <-> cooked yield & servings for pasta, rice, quinoa, oats.
5. `cocktail-batch-party-scaler` — Single-drink recipe -> batch pitcher/dispenser with dilution water %.
6. `pressure-cooker-slow-cooker-converter` — Conventional oven/stovetop time -> slow cooker or pressure cooker time.
7. `freezing-thawing-time-calculator` — Meat/poultry weight -> fridge thawing hours/days & cold-water minutes.
8. `meal-prep-grocery-list-aggregator` — Combine multiple recipes -> deduplicated & summed shopping list.

### 30. `cat_audio` (`audio-tools`): 14 -> 20 (+6, Docker `ffmpeg`)
1. `audio-noise-reduction-highpass-filter` — `highpass`/`lowpass` + `afftdn` FFT denoise for voice/podcast cleanup.
2. `audio-bass-treble-equalizer` — Adjust bass, mid, treble dB bands via ffmpeg `equalizer`.
3. `audio-stereo-panner-balance` — Shift L/R balance or widen/narrow stereo image.
4. `audio-vocal-karaoke-reducer` — Phase-cancel center vocals via ffmpeg `pan`/`stereotools`.
5. `audio-split-into-equal-segments` — Split long audio/podcast into N-second/minute parts in ZIP.
6. `audio-mix-voiceover-background` — Mix voiceover over background music with volume balance.

### 31. `cat_video` (`video-tools`): 14 -> 25 (+11, Docker `ffmpeg`)
1. `video-crop-dimensions` — Crop exact W:H:X:Y or preset aspect ratio.
2. `video-loop-boomerang-maker` — Repeat clip N times or ping-pong boomerang.
3. `video-reverse-clip` — Reverse video + optional reversed audio.
4. `video-fade-in-out-editor` — Fade video & audio in/out from black.
5. `video-brightness-contrast-filter` — Adjust brightness, contrast, saturation, gamma via `eq`.
6. `video-grayscale-sepia-filter` — Apply black & white or warm sepia tone.
7. `video-blur-pixelate-filter` — Apply Gaussian blur or pixelation across clip.
8. `video-fps-frame-rate-changer` — Convert frame rate (15/24/25/30/60 fps).
9. `video-burn-srt-subtitles` — Upload video + `.srt` subtitle file -> burn/hardcode subtitles cleanly.
10. `video-split-into-equal-segments` — Split video into N-second/minute parts in ZIP.
11. `video-image-slideshow-maker` — Upload 2–30 images + optional audio -> MP4 slideshow.
