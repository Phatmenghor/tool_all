# ShadowTools — Final Batch Specification: Categories 32–38 (+128 Common Tools)

**Prepared by:** Team Leader (Research, Architecture, QA & Live/Docker Verification)  
**Developer:** Claude  
**Baseline:** `31` active categories, `829` READY tools, `828` server engines (Flyway `V1`–`V27`).  
**Target After Final Batch:** **`38` active categories**, **`957` READY tools**, **`956` server engines** (`+128` net-new common tools).

---

## Global Rules & Docker Contract
1. **Do NOT modify Flyway migrations V1–V27** or any of the existing **829** tools.
2. **Zero duplication:** never recreate any existing slug or functionality from Categories 1–31.
3. **Pure local execution:** NO AI API calls, NO external network/HTTP/DNS/ping calls.
4. **Docker `read_only: true` + `tmpfs: /tmp` compatibility:** use `tempfile.TemporaryDirectory()` only; for SQLite tools, open uploaded `.db`/`.sqlite` in read-only/copy inside temp dir with size & row caps (`LIMIT 1000`, `PRAGMA query_only = ON`, no `ATTACH DATABASE` or `load_extension`).
5. **Full-stack parity:**
   - **Worker:** `app/tools/<prefix>_tools.py` via `xkit.py`, registered in `app/tools/__init__.py`, static security test, `tests/test_all_<prefix>_engines.py`, and update registry counts (`828 -> 956`) in all `tests/test_all_*_engines.py` + `tests/test_api_security.py`.
   - **Backend:** `catalog/<slug>.json`, `CatalogSyncService.java` (CategorySeed, `syncRegistryTools`, `removeLegacyCategories` 31->38, SEO block), `EngineRegistry.java` (new `Family` entries + 128 slugs), and update `CatalogApiTest`, `JobApiTest`, `PdfPlatformSecurityTest`, `WorkerStubs` (`829 / 957`, `828 / 956`, `38` categories + Khmer names).
   - **Frontend:** `src/lib/<prefix>-tools.ts`, `src/__tests__/<prefix>-tools.test.tsx`, `category-icon.tsx` (verify every Lucide icon exists in installed `lucide-react`), `tool-visual.ts` / `extra-visual.ts`, `tool-guide.ts`, `en.json`, `kh.json` (`npm run i18n:check` must pass), and category `seo_description <= 400` chars.

---

## Category Summary (32–38)
| Sort | ID | Slug | EN Name | KH Name | Icon | Tools |
|---|---|---|---|---|---|---:|
| 32 | `cat_db` | `database-tools` | Database Tools | ឧបករណ៍មូលដ្ឋានទិន្នន័យ | `Table2` | 20 |
| 33 | `cat_sysadmin` | `system-admin-tools` | System Administration Tools | ឧបករណ៍គ្រប់គ្រងប្រព័ន្ធ | `Terminal` | 20 |
| 34 | `cat_api` | `api-integration-tools` | API & Integration Tools | ឧបករណ៍ API និងការតភ្ជាប់ | `Plug` | 20 |
| 35 | `cat_email` | `email-communication-tools` | Email & Communication Tools | ឧបករណ៍អ៊ីមែល និងទំនាក់ទំនង | `Mail` | 18 |
| 36 | `cat_home` | `household-daily-life-tools` | Household & Daily Life Tools | ឧបករណ៍គ្រួសារ និងជីវភាពប្រចាំថ្ងៃ | `Home` | 20 |
| 37 | `cat_prompt` | `ai-prompt-utilities` | AI & Prompt Engineering Tools | ឧបករណ៍ AI និង Prompt | `Sparkles` | 16 |
| 38 | `cat_legal` | `legal-compliance-tools` | Legal & Compliance Templates | ឧបករណ៍ច្បាប់ និងគោលការណ៍ | `Scale` | 14 |

---

## All 128 Net-New Common Tools

### 32. `cat_db` (`database-tools`, 20 tools)
*Do NOT duplicate `sqlite-db-inspector`, `sql-formatter`, `csv-to-sql-inserts`.*
1. `sqlite-readonly-query-runner` — Run safe `SELECT`/`WITH`/`EXPLAIN` queries against uploaded `.sqlite`/`.db` (`PRAGMA query_only = ON`, row limit, CSV/JSON output).
2. `sql-create-table-ddl-builder` — Build `CREATE TABLE` DDL for PostgreSQL, MySQL, or SQLite from column definitions.
3. `sqlite-table-exporter` — Export selected table from uploaded `.sqlite`/`.db` to CSV, JSON, or Excel (`.xlsx`).
4. `json-csv-to-sql-ddl-inserts` — Infer column types from JSON/CSV and output `CREATE TABLE` + batched `INSERT` statements.
5. `sql-minifier-compressor` — Strip comments and collapse whitespace safely while preserving string literals.
6. `sql-ddl-to-mermaid-erd` — Parse `CREATE TABLE` + `REFERENCES` SQL DDL into a Mermaid `erDiagram`.
7. `db-connection-string-builder-parser` — Build or parse PostgreSQL, MySQL, MongoDB, and Redis URI connection strings (masking password in summary).
8. `sql-explain-plan-formatter` — Parse & indent PostgreSQL/MySQL `EXPLAIN` text/JSON plans and highlight sequential scans & high cost nodes.
9. `redis-memory-ttl-estimator` — Estimate Redis RAM usage for N keys/hashes/sets/sorted-sets + TTL expiry calculator.
10. `mongodb-query-aggregation-builder` — Build valid MongoDB `find()` filter & `$match`/`$group`/`$sort` aggregation pipeline JSON.
11. `sqlite-schema-diff-comparator` — Compare two uploaded `.sqlite`/`.db` files for added/removed tables, columns, and indexes.
12. `sql-mock-seed-data-generator` — Generate deterministic SQL `INSERT` seed rows from column types (name, email, int, uuid, date, price).
13. `sql-dialect-converter` — Convert common DDL/queries between MySQL, PostgreSQL, and SQLite (`AUTO_INCREMENT`/`SERIAL`/`AUTOINCREMENT`, backticks/quotes, `LIMIT`).
14. `sql-index-advisor-checker` — Analyze `CREATE TABLE` + `WHERE`/`JOIN`/`ORDER BY` queries to suggest composite indexes.
15. `sql-in-clause-list-formatter` — Turn messy line-separated IDs/strings into safe quoted SQL `IN (...)` or `VALUES` lists with chunking.
16. `db-backup-restore-command-builder` — Generate `pg_dump`/`pg_restore`, `mysqldump`, and `mongodump` CLI commands.
17. `database-storage-size-estimator` — Estimate table + index disk size for N million rows from column data types.
18. `jsonb-path-query-tester` — Test JSONPath / Postgres-style path expressions against pasted JSON.
19. `sql-insert-to-json-csv-converter` — Parse `INSERT INTO table (...) VALUES (...)` statements back into JSON or CSV.
20. `sql-static-safety-lint-checker` — Scan pasted SQL for risky patterns (`DELETE`/`UPDATE` without `WHERE`, `SELECT *`, `DROP`, dynamic string concat).

### 33. `cat_sysadmin` (`system-admin-tools`, 20 tools)
*Do NOT duplicate `chmod-calculator`, `cron-expression-parser`, `env-to-json`, `subnet-cidr-calculator`, `ssh-keypair-generator`.*
1. `dockerfile-linter-best-practices` — Lint pasted `Dockerfile` for root user, `:latest` tags, missing `.dockerignore`/cache layers, `apt-get` cleanup.
2. `docker-compose-validator-mapper` — Parse & validate `docker-compose.yml`, listing services, ports, volumes, networks, and dependency graph.
3. `nginx-server-block-generator` — Generate production Nginx reverse-proxy, static SPA, or SSL redirect config.
4. `apache-htaccess-rule-generator` — Generate `.htaccess` rules for HTTPS redirect, SPA fallback, gzip, cache headers, and IP allow/deny.
5. `systemd-service-timer-generator` — Generate `.service` and `.timer` unit files with restart policy, user, `WorkingDirectory`, hardening flags.
6. `cron-next-runs-systemd-converter` — Compute next 10 execution timestamps for a cron expression and convert to/from `systemd` `OnCalendar`.
7. `kubernetes-yaml-manifest-generator` — Generate Kubernetes `Deployment`, `Service`, and `Ingress` YAML with resource limits & probes.
8. `env-diff-example-sanitizer` — Compare two `.env` files for missing/changed keys or strip secrets into `.env.example`.
9. `nginx-apache-access-log-analyzer` — Parse pasted web access logs -> status code breakdown, top IPs, top paths, error rate, total bytes.
10. `linux-cli-command-builder` — Safe command builder for `tar`, `rsync`, `find`, `ufw`, and `journalctl`.
11. `tls-ssl-cipher-config-generator` — Generate Mozilla Modern/Intermediate TLS config for Nginx, Apache, Caddy, and HAProxy.
12. `hosts-file-formatter-deduplicator` — Clean, sort, deduplicate, and validate `/etc/hosts` entries.
13. `ssh-config-file-generator` — Generate `~/.ssh/config` host blocks including `ProxyJump`, `IdentityFile`, and port forwarding.
14. `gitignore-template-generator` — Combine clean `.gitignore` rules for Python, Node/Next.js, Java/Maven, Go, Docker, macOS, Windows, IDEs.
15. `github-actions-ci-workflow-generator` — Generate `.github/workflows/ci.yml` for Node, Python, Java/Maven, or Docker build.
16. `log-level-stacktrace-filter` — Filter pasted server logs by `ERROR`/`WARN`/`INFO`, group repeated exceptions, and count occurrences.
17. `raid-disk-capacity-iops-calculator` — Calculate usable capacity, fault tolerance, and read/write penalty for RAID 0/1/5/6/10.
18. `server-bandwidth-transfer-calculator` — Estimate monthly egress TB from requests/day × payload KB and transfer time over Mbps/Gbps.
19. `jvm-heap-memory-swap-calculator` — Recommend `-Xms`/`-Xmx`, container `mem_limit`, and Linux swap sizing from host RAM.
20. `well-known-port-protocol-lookup` — Offline lookup of TCP/UDP ports (20–65535), services, protocols, and security notes.

### 34. `cat_api` (`api-integration-tools`, 20 tools)
*Do NOT duplicate `curl-to-fetch-converter`, `http-status-code-lookup`, `query-string-to-json`, `basic-auth-header-generator`, `jwt-*`.*
1. `openapi-swagger-validator-lister` — Parse OpenAPI 3.x / Swagger 2.0 YAML/JSON, validate required fields, and list all endpoints & methods.
2. `postman-collection-converter` — Parse Postman v2.1 JSON -> export `curl`, `fetch`, or Python `requests` snippets.
3. `curl-to-multi-language-converter` — Convert `curl` command into Python `requests`, Go `net/http`, PHP `cURL`, Java `HttpClient`, or Axios.
4. `webhook-hmac-signature-verifier` — Compute & verify GitHub (`X-Hub-Signature-256`), Stripe (`t=...,v1=...`), and Shopify HMAC webhook signatures.
5. `graphql-query-formatter-minifier` — Format, indent, or minify GraphQL queries/mutations and extract operation names.
6. `graphql-sdl-to-typescript-converter` — Convert GraphQL `type`/`input`/`enum` SDL schema into TypeScript interfaces.
7. `json-to-openapi-schema-generator` — Infer an OpenAPI 3.0 `components.schemas` YAML/JSON definition from a sample JSON payload.
8. `rest-api-pagination-envelope-builder` — Generate standardized cursor/offset pagination + RFC 7807 `application/problem+json` error envelopes.
9. `oauth2-pkce-auth-url-builder` — Generate cryptographically random `code_verifier`, S256 `code_challenge`, `state`, and full OAuth2 authorize URL.
10. `curl-command-builder` — Build clean, properly quoted `curl` commands from method, URL, headers, auth, and JSON/form body.
11. `api-rate-limit-backoff-calculator` — Compute exponential backoff + jitter retry schedule and token-bucket burst capacity.
12. `http-cache-control-header-builder` — Build `Cache-Control`, `ETag`, `Vary`, and CDN surrogate headers from caching strategy.
13. `json-rpc-request-response-validator` — Validate JSON-RPC 2.0 request/batch/response payloads against spec rules.
14. `grpc-proto-to-json-template` — Parse `.proto` `message` definitions into sample JSON payloads and field tables.
15. `api-latency-percentile-sla-calculator` — Compute p50, p90, p95, p99, mean, and SLA error-budget burn from latency samples.
16. `multipart-form-urlencoded-builder` — Encode/decode `application/x-www-form-urlencoded` and preview `multipart/form-data` boundaries.
17. `sse-event-stream-parser` — Parse raw `text/event-stream` (`id:`, `event:`, `data:`, `retry:`) chunks into structured JSON events.
18. `http-raw-request-response-parser` — Parse raw HTTP/1.1 wire request/response text into method, path, headers, and body.
19. `api-versioning-deprecation-header-builder` — Generate RFC 8594 `Sunset`, `Deprecation`, and `Link` headers.
20. `graphql-variables-extractor` — Extract `$variable` declarations and types from a GraphQL query and generate a template `variables` JSON.

### 35. `cat_email` (`email-communication-tools`, 18 tools)
*Do NOT duplicate `extract-emails`, `email-qr-generator`.*
1. `eml-raw-email-header-inspector` — Parse pasted raw email headers or `.eml` file -> Received hops, SPF/DKIM/DMARC auth results, subject, sender.
2. `spf-dns-record-builder-checker` — Build `v=spf1` TXT record and count DNS lookup mechanisms (flagging the 10-lookup RFC limit).
3. `dmarc-dns-record-builder-parser` — Build or parse `v=DMARC1` TXT record (`p=`, `sp=`, `pct=`, `rua=`, `ruf=`, `adkim=`, `aspf=`).
4. `dkim-dns-record-formatter` — Format public key into `v=DKIM1; k=rsa; p=...` DNS TXT record (including 255-char chunk splitting).
5. `mailto-link-builder` — Build encoded `mailto:` link + HTML anchor from To, CC, BCC, Subject, and Body.
6. `html-email-signature-generator` — Generate responsive table-based HTML email signature + plain-text fallback.
7. `transactional-email-inline-html-starter` — Generate clean, email-client-safe HTML template (welcome, OTP, receipt, password reset).
8. `email-subject-preheader-spam-checker` — Check subject/preheader char & mobile truncation limits, ALL-CAPS ratio, and common spam trigger words.
9. `batch-email-syntax-role-validator` — Validate email list syntax, deduplicate, flag role addresses (`info@`, `admin@`) and common disposable domains.
10. `ics-calendar-invite-generator-parser` — Create or parse `.ics` (iCalendar VEVENT) files with TZ, summary, location, and attendees.
11. `vcard-vcf-contact-generator-parser` — Create or parse `.vcf` (vCard 3.0/4.0) contact cards.
12. `slack-discord-embed-block-builder` — Build Slack Block Kit or Discord Embed JSON payloads with live structure validation.
13. `email-campaign-deliverability-calculator` — Compute open rate, CTR, CTOR, bounce rate, unsubscribe rate, and ROI.
14. `newsletter-reading-time-link-auditor` — Analyze email HTML/text for reading time, image-to-text ratio, and tracking/UTM links.
15. `plain-text-to-html-email-converter` — Convert plain text/Markdown into clean inline-styled HTML email + multipart preview.
16. `eml-attachment-text-extractor` — Extract text/HTML body and attachment manifest (filenames, sizes, MIME types) from uploaded `.eml`.
17. `email-list-domain-grouper-cleaner` — Group emails by domain, fix common typo domains (`gmial.com` -> `gmail.com`), and export clean CSV.
18. `professional-email-template-generator` — Generate structured templates for follow-ups, OOO auto-responders, meeting recaps, and cold outreach.

### 36. `cat_home` (`household-daily-life-tools`, 20 tools)
*Do NOT duplicate `fuel-trip-cost-calculator`, `electricity-cost-calculator`, `tip-bill-split-calculator`, `age-calculator`.*
1. `household-50-30-20-budget-planner` — Monthly net income & expense list -> 50/30/20 Needs/Wants/Savings breakdown & variance.
2. `group-expense-debt-settler` — Splitwise-style group expenses -> minimum number of transfers to settle all balances.
3. `multi-appliance-electricity-bill-estimator` — List of home appliances (watts × hours/day) + tiered kWh rate -> monthly/yearly bill breakdown.
4. `water-usage-drip-leak-cost-calculator` — Household showers/laundry/dishes + dripping faucet rate -> monthly liters/gallons & bill cost.
5. `ac-btu-room-cooling-calculator` — Room L×W×H, sun exposure, occupants, kitchen/windows -> recommended BTU & kW/tonnage.
6. `home-solar-backup-sizing-calculator` — Critical loads (Wh), backup hours, battery voltage -> inverter W, battery Ah, and solar kWp.
7. `moving-box-truck-volume-estimator` — Rooms & furniture inventory -> estimated m³/ft³ volume, box count, and truck size.
8. `laundry-care-symbol-stain-guide` — Offline interactive lookup for laundry care symbols and stain removal steps by fabric/stain type.
9. `pet-age-calorie-feeding-calculator` — Dog/cat weight, age, neutered/activity status -> human-equivalent age, RER/DER kcal, and daily grams.
10. `garden-soil-mulch-plant-spacing-calculator` — Raised bed / garden dimensions -> soil/mulch volume (L / cu ft / bags) and plant grid count.
11. `car-ev-vs-gas-cost-depreciation-calculator` — Fuel vs kWh price, annual km/mi, maintenance, depreciation -> 5-year TCO comparison.
12. `travel-packing-checklist-budget-pdf` — Trip days, climate, activities -> tailored packing checklist PDF + daily budget split.
13. `subscription-tracker-annual-cost-auditor` — List of monthly/annual subscriptions -> total monthly/yearly/5-year cost & top spenders.
14. `roommate-chore-rotation-schedule-pdf` — Roommates × chores × weeks -> fair rotating schedule table & printable PDF.
15. `itemized-receipt-tax-tip-splitter` — Assign receipt items to people (including shared items) + proportional tax & tip -> exact per-person total.
16. `emergency-fund-runway-calculator` — Essential monthly expenses, target months (3–12), current savings -> gap & monthly savings plan.
17. `tire-size-speedometer-error-calculator` — Compare OEM vs new tire code (e.g. `205/55R16` vs `225/45R17`) -> diameter, circumference, speedo error %.
18. `gift-event-budget-planner` — Occasion/recipient list with budget caps vs actual spend -> remaining budget & summary.
19. `home-maintenance-seasonal-checklist-pdf` — Season/home-type inputs -> printable Spring/Summer/Fall/Winter maintenance checklist PDF.
20. `shoe-ring-clothing-gift-size-finder` — Quick offline cross-reference for ring circumference/US/EU/UK, hat cm, and kids/adult sizing.

### 37. `cat_prompt` (`ai-prompt-utilities`, 16 tools — 100% offline, NO AI APIs)
1. `llm-token-context-window-estimator` — Estimate token count (words/chars/code heuristics) and % usage across 8k/32k/128k/200k/1M windows.
2. `prompt-template-variable-expander` — Expand `{{var}}` prompt template across CSV/JSON rows into ready-to-run prompts.
3. `finetuning-jsonl-validator-counter` — Validate OpenAI/Anthropic chat-format `.jsonl`, check roles, empty turns, and total token estimate.
4. `chat-transcript-json-markdown-converter` — Convert conversation logs between OpenAI/Anthropic JSON and readable Markdown.
5. `llm-api-cost-throughput-calculator` — Input/output tokens × requests/day × model $/1M rates -> daily/monthly/annual cost.
6. `structured-output-json-schema-builder` — Generate strict JSON Schema (`additionalProperties: false`, required fields) from sample JSON.
7. `xml-tag-prompt-wrapper` — Wrap instructions, context, examples, and user query into clean `<instructions>`/`<context>`/`<examples>` XML blocks.
8. `rag-text-chunker-preview` — Split long text into fixed/sentence/paragraph chunks with configurable token/char size and overlap.
9. `prompt-ab-diff-comparator` — Line/word diff two prompt versions with token-delta summary.
10. `prompt-pii-secret-scrubber` — Redact emails, phones, keys, and IPs from text before pasting into external LLMs.
11. `tool-function-calling-schema-validator` — Validate OpenAI/Anthropic/Gemini tool-calling JSON parameter schemas.
12. `few-shot-example-formatter` — Format input/output pairs into consistent few-shot prompt blocks or JSONL.
13. `embedding-vector-storage-calculator` — Vector count × dimensions × float32/float16/int8 -> RAM/disk GB + HNSW overhead estimate.
14. `csv-to-prompt-jsonl-builder` — Map CSV columns into `system`/`user`/`assistant` `.jsonl` training rows.
15. `prompt-whitespace-token-compressor` — Clean redundant blank lines, indentation, and boilerplate to trim token count safely.
16. `llm-context-price-comparison-matrix` — Compare input/output pricing and context limits across configurable model profiles.

### 38. `cat_legal` (`legal-compliance-tools`, 14 tools — 100% offline)
1. `privacy-policy-generator` — App/website details, cookies, analytics, jurisdiction -> GDPR/CCPA-friendly Privacy Policy Markdown/HTML.
2. `terms-of-service-generator` — Service name, jurisdiction, billing/refunds, acceptable use -> Terms of Service Markdown/HTML.
3. `cookie-policy-consent-config-generator` — Cookie categories (necessary/analytics/marketing) -> Cookie Policy + JSON consent banner config.
4. `nda-agreement-pdf-generator` — Disclosing/receiving parties, mutual/one-way, term years, jurisdiction -> printable NDA PDF.
5. `freelance-service-contract-pdf` — Client, contractor, scope, milestones, IP ownership, payment terms -> printable Service Agreement PDF.
6. `dmca-takedown-notice-generator` — Copyright owner, infringing URL, original work -> structured DMCA takedown notice text.
7. `sla-uptime-downtime-calculator` — Compute allowed downtime per day/month/year for `99%` to `99.999%` SLA & credit tiers.
8. `open-source-license-file-generator` — Generate exact `LICENSE` text for MIT, Apache-2.0, GPL-3.0, BSD-3-Clause, ISC, Unlicense.
9. `gdpr-dsr-response-template-generator` — Generate GDPR access/deletion/portability response letters with 30-day deadline calculation.
10. `subprocessor-list-page-generator` — Vendor CSV/list (name, purpose, region) -> clean Subprocessors Markdown/HTML table.
11. `wcag-accessibility-statement-generator` — Organization, conformance level (AA/AAA), contact -> Accessibility Statement HTML/Markdown.
12. `affiliate-disclosure-disclaimer-generator` — FTC-compliant affiliate/medical/financial disclaimer snippets.
13. `data-retention-schedule-builder` — Data types × legal basis × retention period -> structured retention policy table/CSV.
14. `website-imprint-legal-notice-generator` — Company registration, address, tax/VAT ID, contact -> Website Imprint / Impressum HTML/Markdown.
