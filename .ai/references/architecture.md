# Architecture (map to source)

- Frontend `learning-mode/frontend/src`: `app/` routes (`(site)`, `(auth)`, `(dashboard)`, `account`), `features/`,
  `components/`, `workspace/` (the one tool workspace; `screens/<family>.ts`), `tools/client/<family>/` (engines),
  `tools/docs/`, `i18n/`, `redux/`, `utils/axios/`, `lib/`.
- Tools: catalog rows from Flyway, execution in the browser (`CLIENT_SIDE`); layout inferred from options and engine
  (`workspace/lib/infer.ts`).
- Backend `learning-mode/backend/src/main/java/com/shadowtools`: `features/{auth,feedback,masterdata,middleware,scanner,
  settings,shortlink,testing,usage,verification}`, `config/`, `security/` (JWT), `shared/` (responses, pagination,
  rate limit, logging), `exception/`.
- Data: PostgreSQL (Flyway), Redis (cache), resource-storage (images). Compose files in `services/`.
- Docs for more: `docs/ARCHITECTURE.md`, `docs/DEVELOPMENT.md`, `docs/API.md`, `docs/DATABASE.md`, `README.md`.
