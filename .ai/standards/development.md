# Development standards

Project-specific restrictions (Java on Windows, public repo, approvals, shared machine): `rules.md`.
Developer how-to (adding a tool, component table): `docs/DEVELOPMENT.md`.

## Code
- Frontend layers, one direction: `app/<route>/page.tsx` (thin) -> `features/<name>/components` -> `hooks` -> `store`
  (Redux Toolkit) -> `services` (the only place that calls the API) -> `utils/axios`, `lib/errors`. Backend follows
  its existing package layout.
- Components never call axios; they dispatch a thunk (`createApiThunk`) or call a service.
- Typed models in `store/models`; no `any`. Props interface `<Component>Props`.
- Every call site handles failure (`showToast` or inline error with `getErrorMessage`); no empty `catch`.
- UI only from shared components (`components/custom`, `components/button`, `components/shared`); no raw
  `<button>/<input>/<select>/<textarea>/<table>/<img>` outside `components/custom` and `components/ui`.
- Missing prop: add it (optional, default = current behaviour). Missing component: add it once in `components/custom`
  with types, accessible labels, a one-line header comment, a test and a barrel export; then regenerate the reference
  (`node scripts/ai-component-reference.mjs`).
- 2 spaces, double quotes, semicolons, trailing commas; Prettier. A one-line comment at the top of each file and above
  exported symbols; no commented-out code or change history. Split components past about 300 lines.
- Check `package.json` / `pom.xml` before adding a dependency; justify licence, size, maintenance; lazy-load heavy ones.
  New versions need the owner's approval.
- Several workers: one owner per file; one owner for shared registries (`slugs.ts`, client and docs registries,
  manifests, i18n index).

## UI and design rules
- Tokens, type classes, colours, radius, motion, header, brand, auth screens, states: `.ai/design/DESIGN.md`
  (source of truth in code: `learning-mode/frontend/src/styles/globals.css` and `tailwind.config.ts`; do not copy
  values into documents). Shared components: `.ai/design/components.md`. Migration progress: `docs/DESIGN_MIGRATION.md`.
- Semantic tokens only; raw white/black only for document paper, media frames and crop handles.
- Radius through `--r-*`; control heights `--control-sm|md|lg`; touch targets at least `--touch-target`.
- Fonts are self-hosted (Inter, Geist Mono, Noto Sans Khmer, `src/i18n/fonts.ts`).
- Light and dark, English and Khmer, desktop, tablet and phone; empty, loading, result, success and error states.
- All visible text, `aria-label`s and toasts come from `src/i18n/messages/en.json` and `kh.json` via
  `useOptionalI18n().t(...)`: same keys and `{placeholders}` in both. No `t("English", "ខ្មែរ")` pairs, no hardcoded strings.
- Tabs use `AppTabs`; never hand-build `role="tablist"`.
- One public header (`components/site/public-navbar.tsx`) on every public route; language, appearance and sign in/out
  live only in the profile menu. Brand only through `components/site/brand-logo.tsx`.
- Auth screens: `AuthCard`, `.auth-*` rules, `AUTH_FORM` / `AUTH_BUTTON`, one short toast per sign-in/up/out; recovery
  messages never reveal whether an account exists (details in DESIGN.md).

## API
- Prefix `/api/v1/{public|admin|auth|...}`; `/api/v1/public/**` is open, everything else follows `SecurityConfig`.
- New endpoints: `POST` with a validated JSON body (`@Valid @RequestBody`), ids in the body, no path or query
  parameters. Some public reads accept `?lang=en|kh` as well as `Accept-Language`.
- Envelope `ApiResponse{success,message,data,timestamp}`; lists `PaginationResponse` with `pageNo` (from 1),
  `pageSize` (1-100), `search`, `sortBy`, `sortDirection` (`BaseFilterRequest`).
- Status: 400 validation, 401 no token, 403 not allowed, 404 unknown record, 409 conflict (stable code such as
  `SLUG_TAKEN`), 422 rule violated. Errors go through `exception/GlobalExceptionHandler`.
- Feature package: `controller, service, repository, models, dto, mapper, specification`.
- Frontend: endpoint strings only in `features/<name>/services`, return `data`. Details: `docs/API.md`.

## Database
- PostgreSQL 16 in dev and prod (Docker, `docker-compose.yml`, `scripts/deploy`); H2 in PostgreSQL mode in backend
  tests (`learning-mode/backend/src/test/resources`).
- Flyway in `learning-mode/backend/src/main/resources/db/migration` (some in `java/db/migration`), named
  `V<n>__<description>.sql`. Check the folder for the next free number before adding; one owner for the folder at a time.
- Never edit an applied migration, renumber or reuse a version.
- Portable SQL for H2 (PostgreSQL mode) and PostgreSQL: `BOOLEAN`, `TIMESTAMP`, standard `ALTER TABLE`; no vendor-only
  syntax or extensions; test any exception on both engines.
- Soft delete: `is_deleted BOOLEAN NOT NULL DEFAULT FALSE` and `deleted_at TIMESTAMP`; queries filter deleted rows; no
  hard delete of user data.
- Tool catalog entries are Flyway migrations too (`docs/DEVELOPMENT.md`, "Adding a tool").
- Verify on H2 with `bash scripts/test-backend.sh` (Mac only); on PostgreSQL run it with `TEST_DB_URL` (and
  `TEST_DB_DRIVER_CLASS_NAME`) set to a local PostgreSQL 16 database. Heavy: through `bash scripts/with-lock.sh`.
  Without Java report migrations as NOT TESTED.
- Back up before destructive work (`bash scripts/db/backup.sh`, restore `scripts/db/restore.sh`); destructive work
  needs the owner's approval. Never drop volumes started by someone else.
- Name indexes and constraints; index each new foreign key and frequent filter.
- No data, passwords or personal values in migrations; seed only non-sensitive reference data.

## Security
- Auth: JWT and login in `learning-mode/backend/src/main/java/com/shadowtools/features/auth`; filter chain and rules in
  `.../security/SecurityConfig.java`. Do not weaken them to make a test pass.
- Every `/api/v1/admin/**` endpoint requires the admin role; new endpoints are protected unless explicitly public;
  test allowed and denied roles.
- Known gap: the default admin e-mail and a seed password default sit in `application-dev.yaml` and
  `application-local.yaml` (e-mail default also in `application-prod.yaml` and `.env.example`). They must become
  required environment variables with no default. `.env.example` holds placeholders only;
  `ProductionSecretsConfig.java` guards production values.
- Scanner: `features/scanner/component/TargetGuard.java` and `IpPolicy.java` block private, loopback and internal
  targets (SSRF). Keep every outbound fetch behind the guard; do not follow redirects past it.
- CORS in `SecurityConfig.java`: known origins only, never `*` with credentials.
- Rate limits: `api-rate-limits.yml`, `RateLimitProperties.java`; each new public endpoint needs a limit.
- Validate input on the server (type, size, format) even when the client validates it.
- Never log tokens, passwords, keys, cookies or personal data (log ids, not content); no credentials in URLs; never
  default to disabling TLS checks.
- Tools only generate or analyse text and never run commands; destructive output needs a warning, preview and confirm.
- Security work is defensive only: systems the owner controls, report findings, no exploit code.
- Public repo: nothing private in any file, test, doc or log. Before a push run `bash scripts/check-no-binaries.sh`.
