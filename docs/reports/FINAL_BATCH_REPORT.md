# Shadow Tools - Final Batch Report (Categories 32-38)

Date: 2026-12-05. Spec: `CLAUDE_FINAL_BATCH_SPEC.md`. Status: **all 7 categories / 128 tools implemented**.

## Before / after
| | Before | After |
|---|---|---|
| Active categories | 31 | **38** |
| READY tools (unique slugs in catalogs) | 829 | **957** |
| Worker engines (`len(REGISTRY)`) | 828 | **956** |
| Flyway migrations | V1-V27 | V1-V27 (untouched, no new migration) |
| Existing 829 tools | - | untouched |

## Per-category counts
| # | Code | Slug | Tools | Worker module | Tests (worker) |
|---|---|---|---|---|---|
| 32 | cat_db | database-tools | 20 | `db_tools.py` | 30 |
| 33 | cat_sysadmin | system-admin-tools | 20 | `sysadmin_tools.py` | 29 |
| 34 | cat_api | api-integration-tools | 20 | `api_tools.py` | 29 |
| 35 | cat_email | email-communication-tools | 18 | `email_tools.py` | 27 |
| 36 | cat_home | household-daily-life-tools | 20 | `home_tools.py` | 29 |
| 37 | cat_prompt | ai-prompt-utilities | 16 | `prompt_tools.py` | 25 |
| 38 | cat_legal | legal-compliance-tools | 14 | `legal_tools.py` | 23 |
| | | **Total** | **128** | | **192** |

Names (EN / KH): Database Tools / ឧបករណ៍មូលដ្ឋានទិន្នន័យ; System Administration Tools / ឧបករណ៍គ្រប់គ្រងប្រព័ន្ធ; API & Integration Tools / ឧបករណ៍ API និងការតភ្ជាប់; Email & Communication Tools / ឧបករណ៍អ៊ីមែល និងទំនាក់ទំនង; Household & Daily Life Tools / ឧបករណ៍គ្រួសារ និងជីវភាពប្រចាំថ្ងៃ; AI & Prompt Engineering Tools / ឧបករណ៍ AI និង Prompt; Legal & Compliance Templates / ឧបករណ៍ច្បាប់ និងគោលការណ៍.
Icons: Table2, Terminal, Plug, Mail, Home, Sparkles, Scale (all verified in lucide-react 1.84.0). Every seo_description is 400 characters or fewer (asserted by the generator).

## Docker / safety contract
- Pure local execution. No AI APIs, no outbound HTTP/DNS/SMTP. The static-safety test of each category scans the module source for network libraries, `shell=True` and AI SDKs, and passes.
- `read_only: true` compatible: only `tempfile.TemporaryDirectory()`.
- SQLite tools: magic-byte check, read-only temp copy, `file:...?mode=ro`, `PRAGMA query_only=ON`, extension loading disabled, authorizer (no ATTACH), progress-handler time limit, 1,000-row cap.
- Prompt tools are 100% offline. Token counts are documented statistical estimates (about 15-25% accuracy), not a real tokenizer.
- DKIM tool refuses a pasted PRIVATE KEY. The email and API tools never send, resolve or fetch anything.
- Legal tools produce drafts with a "not legal advice" notice. `open-source-license-file-generator` uses the official Apache-2.0 and GPL-3.0 text vendored in `app/tools/licenses/` (taken from the system licence files); MIT, BSD-3-Clause, ISC and Unlicense are built in. Copy the `app/tools/licenses/` folder with the image (`COPY app ./app` already does).
- PDF outputs (packing checklist, chore schedule, home maintenance, NDA, freelance contract) use reportlab via the shared `doc_common.build_pdf`.

## Tool lists
**32 Database (20):** sqlite-readonly-query-runner, sql-create-table-ddl-builder, sqlite-table-exporter, json-csv-to-sql-ddl-inserts, sql-minifier-compressor, sql-ddl-to-mermaid-erd, db-connection-string-builder-parser, sql-explain-plan-formatter, redis-memory-ttl-estimator, mongodb-query-aggregation-builder, sqlite-schema-diff-comparator, sql-mock-seed-data-generator, sql-dialect-converter, sql-index-advisor-checker, sql-in-clause-list-formatter, db-backup-restore-command-builder, database-storage-size-estimator, jsonb-path-query-tester, sql-insert-to-json-csv-converter, sql-static-safety-lint-checker.

**33 System Admin (20):** dockerfile-linter-best-practices, docker-compose-validator-mapper, nginx-server-block-generator, apache-htaccess-rule-generator, systemd-service-timer-generator, cron-next-runs-systemd-converter, kubernetes-yaml-manifest-generator, env-diff-example-sanitizer, nginx-apache-access-log-analyzer, linux-cli-command-builder, tls-ssl-cipher-config-generator, hosts-file-formatter-deduplicator, ssh-config-file-generator, gitignore-template-generator, github-actions-ci-workflow-generator, log-level-stacktrace-filter, raid-disk-capacity-iops-calculator, server-bandwidth-transfer-calculator, jvm-heap-memory-swap-calculator, well-known-port-protocol-lookup.

**34 API (20):** openapi-swagger-validator-lister, postman-collection-converter, curl-to-multi-language-converter, webhook-hmac-signature-verifier, graphql-query-formatter-minifier, graphql-sdl-to-typescript-converter, json-to-openapi-schema-generator, rest-api-pagination-envelope-builder, oauth2-pkce-auth-url-builder, curl-command-builder, api-rate-limit-backoff-calculator, http-cache-control-header-builder, json-rpc-request-response-validator, grpc-proto-to-json-template, api-latency-percentile-sla-calculator, multipart-form-urlencoded-builder, sse-event-stream-parser, http-raw-request-response-parser, api-versioning-deprecation-header-builder, graphql-variables-extractor.

**35 Email (18):** eml-raw-email-header-inspector, spf-dns-record-builder-checker, dmarc-dns-record-builder-parser, dkim-dns-record-formatter, mailto-link-builder, html-email-signature-generator, transactional-email-inline-html-starter, email-subject-preheader-spam-checker, batch-email-syntax-role-validator, ics-calendar-invite-generator-parser, vcard-vcf-contact-generator-parser, slack-discord-embed-block-builder, email-campaign-deliverability-calculator, newsletter-reading-time-link-auditor, plain-text-to-html-email-converter, eml-attachment-text-extractor, email-list-domain-grouper-cleaner, professional-email-template-generator. (`extract-emails` and `email-qr-generator` not duplicated.)

**36 Household (20):** household-50-30-20-budget-planner, group-expense-debt-settler, multi-appliance-electricity-bill-estimator, water-usage-drip-leak-cost-calculator, ac-btu-room-cooling-calculator, home-solar-backup-sizing-calculator, moving-box-truck-volume-estimator, laundry-care-symbol-stain-guide, pet-age-calorie-feeding-calculator, garden-soil-mulch-plant-spacing-calculator, car-ev-vs-gas-cost-depreciation-calculator, travel-packing-checklist-budget-pdf, subscription-tracker-annual-cost-auditor, roommate-chore-rotation-schedule-pdf, itemized-receipt-tax-tip-splitter, emergency-fund-runway-calculator, tire-size-speedometer-error-calculator, gift-event-budget-planner, home-maintenance-seasonal-checklist-pdf, shoe-ring-clothing-gift-size-finder. (`fuel-trip-cost-calculator`, `electricity-cost-calculator`, `tip-bill-split-calculator`, `age-calculator` not duplicated.)

**37 Prompt (16):** llm-token-context-window-estimator, prompt-template-variable-expander, finetuning-jsonl-validator-counter, chat-transcript-json-markdown-converter, llm-api-cost-throughput-calculator, structured-output-json-schema-builder, xml-tag-prompt-wrapper, rag-text-chunker-preview, prompt-ab-diff-comparator, prompt-pii-secret-scrubber, tool-function-calling-schema-validator, few-shot-example-formatter, embedding-vector-storage-calculator, csv-to-prompt-jsonl-builder, prompt-whitespace-token-compressor, llm-context-price-comparison-matrix.

**38 Legal (14):** privacy-policy-generator, terms-of-service-generator, cookie-policy-consent-config-generator, nda-agreement-pdf-generator, freelance-service-contract-pdf, dmca-takedown-notice-generator, sla-uptime-downtime-calculator, open-source-license-file-generator, gdpr-dsr-response-template-generator, subprocessor-list-page-generator, wcag-accessibility-statement-generator, affiliate-disclosure-disclaimer-generator, data-retention-schedule-builder, website-imprint-legal-notice-generator.

## Verified test cases (known-answer examples)
- **DB:** read-only runner rejects writes, ATTACH and extension loading, caps rows at 1,000; EXPLAIN cost range `0.29..120.50` parsed correctly; schema diff finds added/removed columns.
- **SysAdmin:** cron/OnCalendar round trip gives `9` not `09`; hosts conflict only when same IP version; K8s probe indentation; log analyzer counts per status.
- **API:** HMAC signature known vectors (valid, bad, missing timestamp); raw HTTP Content-Length 16; GraphQL union and spread handling; PKCE challenge is base64url(SHA-256).
- **Email:** SPF with 11 includes reports 11 lookups and over-limit; `+all` and `ptr` flagged; DMARC build gives `v=DMARC1; p=reject; rua=mailto:a@example.com; adkim=s` and host `_dmarc.example.com`; DKIM refuses PRIVATE KEY and wrong keys, real RSA-2048 key needs 4 quote marks (2 chunks); ICS lines are folded to 75 bytes and output is identical on repeat runs; mailto link encodes `#`, `&` and newlines (`%23`, `%26`, `%0D%0A`) and blocks header injection; EML extractor lists `setup.exe` as risky and rejects non-email text.
- **Home:** 50/30/20 on 1,500: needs 780 (target 750, over), savings 150 (short 150); group settle: balances Alice +25, Bob +10, Carol -35 gives 2 transfers; receipt split 67.50 + 8% tax + 15% tip = **83.02**, per-person totals add to the cent; tire 205/55R16 vs 225/45R17: 631.9 mm vs 634.3 mm, +0.38%, 100 shows 100.4 true; emergency fund 900/month x 6 = 5,400, gap 4,200, 350/month, 28 months at 150; solar 4,160 Wh gives 600 W inverter, 255 Ah at 24 V, 1.45 kWp; AC 5x4 m, 2.8 m ceiling = 15,000 BTU (4.4 kW, 1.25 t); EV vs gas 5-year TCO 22,882.8 vs 20,994.2.
- **Prompt:** template expander output `Write a friendly product description for LED desk lamp in 40 words.`; API cost 2,000 in + 500 out at $3/$15 x 5,000 calls = $0.0135 per call, $67.50 per day; embedding 5M x 1536 float32 = 30.72 GB vectors, int8 = 7.68 GB, binary = 0.96 GB; scrubber redacts email, phone, IP, API key, password, Luhn-valid card and URL credentials, and leaves non-Luhn digit strings alone when phone matching is off; function-calling validator catches strict-mode violations and duplicate names.
- **Legal:** SLA 99.9% = 43m 12s per month, 8h 45m 36s per year, 99% = 3d 15h 36m per year; credit tier 10% for 99.5% uptime; GDPR DSR received 2026-12-01 gives respond-by 2026-12-31 (30 days), 2027-01-01 (one month), max 2027-03-01 (extended); received 2026-01-31 gives one month = 2026-02-28; GPL-3.0 and Apache-2.0 texts are the full official length (over 34,000 and 11,000 characters); NDA end date 2028-12-05; freelance contract total 2,000.00 with 3 milestones; PDFs begin `%PDF-`.

## Checks run
| Check | Result |
|---|---|
| Worker pytest, all files (run in slices because of the 2-minute tool limit) | **all pass** except 4 PDF tests that need Ghostscript/OCR (see below). 192 new tests for the 7 categories, 262 image tests, 37 video tests |
| Registry assertions | `len(REGISTRY) == 956`; `/health` tools == 956; image test sum 345 -> 473 |
| `tsc --noEmit` | clean |
| `vitest run` | 46 files, **462 tests passed** |
| `npm run i18n:check` | passed, 2,555 keys in en.json and kh.json |
| `next build` | passed (20/20 static pages) |
| Catalog parity | each category catalog matches the worker declarations; 957 unique tool slugs; 38 `CategorySeed` entries |
| Java | brace/paren balance verified on CatalogSyncService, EngineRegistry, WorkerStubs, CatalogApiTest, JobApiTest, PdfPlatformSecurityTest. **Not compiled or run** (see below) |

## Modified / new files
- **Worker (`shadowtools-worker`):** new `app/tools/{db,sysadmin,api,email,home,prompt,legal}_tools.py`, `app/tools/licenses/{GPL-3.0,Apache-2.0}.txt`, `tests/test_all_{db,sysadmin,api,email,home,prompt,legal}_engines.py`; edited `app/tools/__init__.py` (7 modules in `XK_MODULES`); count bumps 828 -> 956 in `tests/test_all_{calc,color,data,dev,file,font,qr,random,text,time,unit}_engines.py`, `test_api_security.py`; image test sum 345 -> 473; PDF registry test exclusion list gets the 7 new modules.
- **Backend:** 7 new `catalog/*.json` plus `scripts/gen_*_catalog.py`; `CatalogSyncService.java` (7 `CategorySeed`, `syncRegistryTools`, SEO titles); `EngineRegistry.java` (7 `Family` values, 128 `reg(...)` lines); tests `WorkerStubs.java`, `CatalogApiTest.java` (829 -> 957, 31 -> 38), `JobApiTest.java` (829 -> 957), `PdfPlatformSecurityTest.java` (828 -> 956, 829 -> 957, 31 -> 38). No Flyway change.
- **Frontend:** new `src/lib/{db,sysadmin,api,email,home,prompt,legal}-tools.ts`, 7 matching `src/__tests__/*-tools.test.tsx`; edited `category-icon.tsx`, `tool-visual.ts`, `extra-visual.ts`, `extra-tools.ts`, `tool-guide.ts`, `en.json`, `kh.json` (guides, FAQs and category names for all 128 tools in English and Khmer).

## Environment notes (for review)
1. **Maven / javac are not available here**, so the Java and Spring tests were not compiled or run. Please run `mvn test` on your machine (expect `CatalogApiTest`, `JobApiTest`, `PdfPlatformSecurityTest` to use the new 957 / 956 / 38 numbers).
2. **4 PDF worker tests fail only because this environment lacks Ghostscript and Khmer OCR data** (`test_convert_pdf_formats`, `test_pdf_to_csv_and_extract_tables`, `test_ocr_engine`, `test_khmer_ocr_with_khm_lang`). They were failing the same way before this batch.
3. The Docker image was not built here. Nothing new needs system packages (reportlab, cryptography and bs4 were already installed).
4. Token and size estimates, DNS records, configs and legal documents are drafts or estimates. Each tool says so in its result and in the in-page guide.
5. One note on a shared design choice: SPF lookups count only the mechanisms visible in the pasted record, because resolving nested `include:` records would need DNS (not allowed).
