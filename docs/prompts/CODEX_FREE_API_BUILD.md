# CODEX TASK | Finish and restructure the ShadowTools Free REST API Playground

Work in /d/Development/tool_all (Git Bash), branch test/full-tool-verification. Do not commit, push, switch branches, reset, publish or delete volumes.
Preserve unrelated edits. Keep a progress matrix in docs/FREE_API_PROGRESS.md (method + normalized route -> implementation, docs, test) and resume from it.
Do not stop between groups. Only mark something done after it ran and passed. Never claim a test passed that was not executed.

## 0. Where things stand (read first)
- shadowtools-free-api already exists: 273 routes in shadowtools-free-api/matrix.csv (this is the route inventory: keep every route, method, singular/plural name exactly).
  REPORT.md says it was verified only on H2, with 1 Java test, no real PostgreSQL/Redis run, and no real browser run. Those are the gaps to close.
- Code is one flat package (com.shadowtools.free) with Routes.java at ~1,550 lines. This must be restructured (section 1).
- Frontend: shadowtools-frontend/src/components/free-api.tsx (+ free-api-contract.json) and src/app/(site)/free-api/[tab]/page.tsx and src/app/(dashboard)/admin/free-api/page.tsx.
- Main backend bridge: shadowtools-backend/src/main/java/com/shadowtools/FreeApiBridge.java and catalog/free-api.json.
- A separate Codex run is cleaning the repo root (docs/CODEX_CLEANUP.md, docs/CLEANUP_PROGRESS.md). Wait until docs/CLEANUP_PROGRESS.md says finished before moving files; do not fight over paths.

## 1. FOLLOW THE SHADOWTOOLS STRUCTURE, CODE STYLE AND COMPONENTS EXACTLY
Read shadowtools-backend/src/main/java/com/shadowtools first (features/catalog is the model) and docs/ADD_NEW_TOOL.md, shadowtools-frontend/AGENTS.md.
Backend (shadowtools-free-api, package com.shadowtools.free):
```
FreeApiApplication
config/        WebConfig (CORS, preflight, exposed quota headers), SecurityConfig, OpenApiConfig, SchedulingConfig, @ConfigurationProperties classes
enums/         KeyStatus, Module, MediaKind ...
exception/     ApiException, ErrorCode (API_KEY_REQUIRED, API_KEY_EXPIRED ...), GlobalExceptionHandler
common/        ApiResponse, PageResponse, QueryParams, ClockProvider (injectable UTC clock), validation helpers
features/
  sandbox/ keys/ auth/ users/ roles/ quotas/ media/ docs/ management/ (internal, service-to-service only)
  ecommerce/ (catalog, cart, order, payment, wishlist, review, address, coupon, banner, dashboard)
  movie/ (movies, genres, countries, people, watch, feedback, banner, dashboard)
  each feature: controller/ dto/ mapper/ models/ repository/ service/ service/impl/ specification/ (only what it needs)
```
- Same naming, DTO (records), mapper, ApiResponse/exception style, Flyway migrations (db/migration, add new versions only) as shadowtools-backend.
- Thin controllers. Generic CRUD (/all, paginated, by id, create, PUT, PATCH, DELETE, search, filter, sort, fields) through ONE reusable base service/controller helper; each resource only declares fields, filters, validation, relations. No copy-paste per resource.
- No class over ~300 lines. Remove Routes, Playground, Keys, Practice, Media, Limits, Samples, Replies, Contract, Management flat classes by moving code into features.
- Tests mirror the packages (one class per service and controller group). Use a real PostgreSQL (Testcontainers if Docker works, otherwise the compose postgres on an isolated test database) and real Redis, not only H2.
- Move FreeApiBridge into shadowtools-backend features/freeapi (controller/dto/service/config), same layers as other features, existing admin authorization, audit and settings conventions.
Frontend (shadowtools-frontend only, no second frontend):
```
src/app/(site)/free-api/ page.tsx, [tab]/page.tsx ; src/app/(dashboard)/admin/free-api/page.tsx (thin)
src/components/free-api/ landing/ docs/ playground/ keys/ dashboard/ admin/ hooks/ lib/   (one component per file, <250 lines, typed, no any)
```
- Reuse src/components/ui, layout, tables, shared, existing header/footer, admin sidebar, theme, EN + KH translations, existing ads. Same visual style and spacing as the other pages.
- No hand-written endpoint list: generate the contract file with a script in shadowtools-frontend/scripts from the live OpenAPI (operation ids), drive navigation, forms, snippets (cURL, fetch, Python, Java) and collection export (Postman, Insomnia, OpenAPI) from it. Cache a last-known-good snapshot.

## 2. Functional contract (unchanged from the original task; routes are in matrix.csv)
- One public listing "Free REST API Playground", slug free-api, category Developer Tools, strategy NOT client-side, localized EN/KH content, guides, FAQs, SEO, admin visibility/order controls, admin edits preserved. Regenerate manifests/specs with the repo scripts and update count tests.
- /free-api landing (hero, docs + try actions, E-commerce and Movie cards, working guest GET, limits/expiry note), /free-api/docs (260px grouped searchable sidebar, article, right code panel; tablet code below; phone drawer; all 19 tutorials; deep links, back/forward, refresh; keyboard + focus + Khmer typography; both themes), /free-api/playground (Try it prefilled and not sent, guest/personal mode, side-by-side or tabbed request/response, formatted/raw/headers/table/image/video views, cancel, retry only for safe methods, reset, resizable panes, history without secrets, never auto-replay writes, only the configured trusted API origin, no arbitrary proxy, keys never in URLs, no private platform key in bundles), /free-api/my-keys (summary cards, table, create/view/edit/extend/regenerate/enable/disable/reset/revoke/delete, secret shown once, 7-day default message), /free-api/dashboard (stats, charts, sandbox records, restore default, reset, extend, export).
- API behaviour: public GET of defaults without key; key required for writes; invalid key never falls back to public; immutable defaults + per-key overrides/additions/deletion markers; isolation applied before filter/sort/count/paginate; sandbox id in cache keys; rotation keeps data; UTC + injectable clock; expiry enforced immediately; idempotent cleanup; account and key quotas atomic (5 keys, 120 rpm/key, 10,000/day/key, 1,000 records, 50 MB, 5 MB image, 90-day max); separate video bandwidth limit; secrets stored hashed, masked in lists, never logged or in URLs; permissions are NOT implemented (roles only); default sample data counts exactly as the original spec (users 100, categories 30, brands 50, products 1,000, ... movies 500 ... comments 1,000), stable, seeded once, no duplicates on restart; media through backend only, approved sources, local fallbacks, cache, no external calls per request; response envelope and error codes as in the original spec; Cambodian and international sample data with EN + KH content.
- Deployment: one service in docker-compose (port 8082 if free), separate database + least-privilege user, isolated Redis keys, health check, migrations, persistent storage, .env.example, Git Bash start/test/diagnostic/rollback scripts under scripts/deploy, dedicated API host in the reverse proxy, CORS/preflight/exposed quota headers/timeouts/upload sizes, admin routes internal, local vs production docs, behaviour when the service is down (frontend shows unavailable state, snapshot docs).
- Admin: Free API Management in the existing admin nav: overview, module switches, listing visibility vs API disable, maintenance mode, sanitized usage/errors, keys + sandboxes, quota and retention settings, media/sample data controls, docs sync status, links to CMS and ads; real save/reload/validation/persistence/cache invalidation; admin auth + service-to-service auth + audit; no secrets in UI.

## 3. What MUST be proven (this is the missing part)
1. Route matrix: compare matrix.csv vs running OpenAPI vs real HTTP, all 273 operations, against REAL PostgreSQL and REAL Redis on the running service. A documented route is not proof.
2. Per CRUD resource (27): create, read, update, patch, delete, both list modes, search, filter, sort, combined params, invalid input/id, missing record, empty result, duplicate, invalid relation. Assert persistence and returned data, not just status codes.
3. Isolation: guest, owner A with two keys, owner B, cross-owner 404/403, rotation, expiry (controlled clock), extension, cleanup, reset, concurrent quota limits, media upload and playback, restart persistence.
4. Business rules: roles (default ADMIN/USER, no delete of assigned role, no duplicate code, last active admin protected, no passwords returned), order/payment totals, stock, rating limits, relation checks.
5. Real browser automation (Chrome via playwright-core with executablePath, or the Claude in-app browser if told): listing, docs search and deep links, each Send with safe fixtures, keys page actions, dashboard, admin controls, EN + KH, light + dark, desktop/tablet/mobile; check console, network, service logs; sanitized screenshots in docs/free-api/screenshots.
6. Repo checks: free-api mvn test, backend mvn -q -o test, frontend npx tsc --noEmit -p . , npx vitest run, npx next build, docker compose config, local start. Existing tools and website login must not regress.
7. Report (docs/FREE_API_REPORT.md): documented vs implemented vs tested operation counts separately, test counts passed/failed/skipped (real numbers), isolation / retention / media / UI results, screenshots, URLs, exact Git Bash commands, changed files, honest limitations. If something could not run, say why; do not mark it done.
