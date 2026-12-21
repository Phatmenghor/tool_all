# CODEX PROMPT | Restructure Free API to follow the ShadowTools backend and frontend structure

Work in D:/Development/tool_all (Git Bash: /d/Development/tool_all), branch test/full-tool-verification.
Do not commit, push, switch branches, reset, or delete volumes. Keep every behaviour, route, response and test result the same:
this is a REFACTOR ONLY. Run the full route matrix and all tests before and after, and show both counts.

## Why
`shadowtools-free-api/src/main/java/com/shadowtools/free/` is ONE flat package of 11 classes, and `Routes.java` alone is 1,548 lines.
The main backend (`shadowtools-backend`) is organised by feature, each with `controller / dto / mapper / models / repository / service(+impl) / specification`.
`shadowtools-frontend/src/components/free-api.tsx` and `src/app/(site)/free-api/[tab]/page.tsx` hold the whole UI in a few files.
Make the new service and its UI look exactly like the rest of the project, so any developer who knows the backend finds things in the same places.

## 1. Read first (do not skip)
- `shadowtools-backend/src/main/java/com/shadowtools/` : copy its package layout, naming, DTO style (`XxxDtos.java` records), mapper style, `ApiResponse` / exception handling in `exception/`, `config/`, `enums/`.
- `shadowtools-backend/src/main/java/com/shadowtools/features/catalog/` as the model feature (controller, dto, mapper, models, repository, service + impl, specification).
- `docs/ADD_NEW_TOOL.md`, `shadowtools-frontend/AGENTS.md`.
- `shadowtools-free-api/matrix.csv`, `inventory.py`, `check.py`, `verify.py` (the route matrix that must stay green).

## 2. Target backend layout (`shadowtools-free-api`, base package `com.shadowtools.free`)
```
com/shadowtools/free/
  FreeApiApplication.java
  config/            WebConfig (CORS, exposed quota headers), SecurityConfig, OpenApiConfig, SchedulingConfig, properties classes
  enums/             KeyStatus, HttpMethodType, Module, MediaKind ...
  exception/         ApiException, ErrorCode (API_KEY_REQUIRED, API_KEY_EXPIRED ...), GlobalExceptionHandler
  common/            ApiResponse, PageResponse, Pagination, QueryParams, Clock provider, ids, validation helpers
  features/
    sandbox/         overlay of immutable defaults + per-key overrides/additions/deletion markers, reset, extend, cleanup
    keys/            API key CRUD, regenerate/extend/enable/disable/revoke/reset, usage, statistics, hashing
    auth/            practice register/login/logout/refresh/me/profile/change-password (sandbox only)
    users/           users CRUD (sandbox)
    roles/           roles CRUD (sandbox)
    ecommerce/       one sub-package per resource group: catalog (categories, brands, products), cart, order, payment, wishlist, review, address, coupon, banner, dashboard
    movie/           movies, genres, countries, people (actors, directors), watch (watchlists, favorites, histories, continue-watching), feedback (ratings, reviews, comments), banner, dashboard
    media/           random media endpoints, file upload/download, fallbacks, attribution, bandwidth limit
    quotas/          rate limits, account and key quotas, atomic counters
    management/      internal admin endpoints used only by shadowtools-backend (service-to-service)
    docs/            public OpenAPI contract, operation ids, snapshot
```
Each feature has: `controller/ dto/ mapper/ models/ repository/ service/ service/impl/ specification/` (only the folders it needs).
Rules:
- Controllers are thin: parse, call a service, return `ApiResponse`. No SQL, no business rules in controllers.
- Generic CRUD (`/all`, paginated list, by id, create, PUT, PATCH, DELETE, search, filter, sort, fields) goes through ONE reusable base (`AbstractSandboxCrudService` plus `CrudController` helper). Each resource only declares its fields, filters, validation and relations. No copy-pasted per-resource code.
- `Routes.java`, `Playground.java`, `Keys.java`, `Practice.java`, `Media.java`, `Limits.java`, `Samples.java`, `Replies.java`, `Contract.java`, `Management.java` must disappear: every class moves into the right feature/layer. No class over ~300 lines.
- Flyway migrations stay in `db/migration` (do not edit applied V1-V3; add new ones only if the schema changes).
- Tests mirror the same packages under `src/test/java`, one test class per service and per controller group. Keep `ExpiryTest`; split large tests by feature.
- Keep the Maven build, Dockerfile, `.env.example`, port 8082 and every endpoint path identical.

## 3. Target frontend layout (inside `shadowtools-frontend`, no second frontend)
```
src/app/(site)/free-api/                     page.tsx (landing)  [tab]/page.tsx (docs | playground | my-keys | dashboard)
src/app/(dashboard)/admin/free-api/page.tsx  (admin, thin)
src/components/free-api/
  landing/        Hero, GuestExample, ModuleCards, LimitsNote
  docs/           DocsLayout, EndpointSidebar, EndpointArticle, ParamTable, SchemaView, CodeSamples (cURL, fetch, Python, Java), Tutorials, ExportMenu
  playground/     PlaygroundLayout, RequestPanel (Params, Path, Headers, Auth, Body, FormData, Upload), ResponsePanel (JSON, Raw, Headers, Table, Media), HistoryList, KeySelector, ResizablePanes
  keys/           KeysTable, CreateKeyDialog, ExtendDialog, KeyDetails, RevealOnce, ConfirmDialog
  dashboard/      Stats, RequestsChart, SandboxRecords, ResetActions
  admin/          Overview, ModuleSwitches, Maintenance, Usage, Settings
  hooks/          useContract, useFreeApiKeys, useRequestRunner, useHistory (secrets redacted)
  lib/            client (trusted origin only), snippets, redact, contract types
```
- Reuse `src/components/ui`, `layout`, `tables`, `shared`, the existing header/footer, translations (EN + KH) and ads; no new design system.
- Move `free-api-contract.json` out of `components/` into a generated file produced from the live OpenAPI contract by a script in `shadowtools-frontend/scripts/`. No hand-written endpoint list.
- Every file under ~250 lines, one component per file, typed props, no `any`.
- Tests next to the existing ones in `src/__tests__/`, split per area (docs, playground, keys, dashboard, admin).

## 4. Main backend side
- `shadowtools-backend/src/main/java/com/shadowtools/FreeApiBridge.java` sits in the root package. Move it to `features/freeapi/` with controller / dto / service / config, the same layers as other features. Admin routes use the existing admin authorization, audit log and settings conventions.

## 5. How to work and prove it
1. Write down the current state first: `git status --short`, line counts of every Java and TSX file, route matrix result, test counts (backend free-api, backend, frontend).
2. Refactor feature by feature (keys, sandbox, auth, users, roles, media, quotas, then ecommerce, then movie, then docs/management), running the free-api tests after each feature.
3. After all moves run: free-api `mvn -q test`, `python verify.py` (route matrix), backend `mvn -q -o test`, frontend `npx tsc --noEmit -p .`, `npx vitest run`, `npx next build`.
4. Browser check with real automation: landing, docs deep link, a guest Send, key creation, dashboard, admin page, English and Khmer, light and dark, desktop and mobile.
5. Report: before/after file tree, largest-file table, test counts before and after, and anything you could not verify. If any count drops or any route changes, stop and fix before continuing.

## Commands to see the structure yourself (Git Bash)
```bash
cd /d/Development/tool_all
# Java classes of the new service with line counts
find shadowtools-free-api/src -name "*.java" | xargs wc -l | sort -n
# package tree of the new service vs the main backend
find shadowtools-free-api/src/main/java -type d | sed 's|.*/java/||'
find shadowtools-backend/src/main/java -maxdepth 5 -type d | sed 's|.*/java/||'
# frontend files of the feature
find "shadowtools-frontend/src/app/(site)/free-api" "shadowtools-frontend/src/app/(dashboard)/admin/free-api" shadowtools-frontend/src/components -name "*free-api*" -o -path "*free-api*" -type f
# everything Codex added and not yet committed
git status --short | grep -i free
```
