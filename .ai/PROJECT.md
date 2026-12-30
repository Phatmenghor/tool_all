# Project entry point

Monorepo of **Learning Mode** (formerly ShadowTools), a web app of several thousand developer and office tools that run in the browser, plus
supporting apps. Development stage, not production. Branch `development` (`main` is the PR base).

## Apps and layout
| Path | What | Stack |
|---|---|---|
| `learning-mode/frontend` | Public site, tool workspace, admin, account | Next.js 16, React 19, TypeScript, Tailwind, Redux Toolkit |
| `learning-mode/backend` | API, catalog, auth, usage, admin | Spring Boot 3.5, Java 25, PostgreSQL (Flyway), Redis |
| `learning-mode/free-api` | Public free API service | Spring Boot |
| `movie/`, `resource-storage/` | Movie app; shared image storage | Spring Boot and web frontend |
| `services/`, `scripts/`, `docker-compose.yml`, `docker/` | Postgres, Redis, storage; deploy, test and helper scripts | Docker |

## Read next (only what the task needs)
- Always: [WORKFLOW.md](WORKFLOW.md), [MEMORY.md](MEMORY.md), [standards/rules.md](standards/rules.md).
- Standards: [development](standards/development.md) (code, UI, API, database, security), [testing](standards/testing.md).
- Skills: `skills/{research,design,development,testing,delivery}/SKILL.md`. Design: [design/DESIGN.md](design/DESIGN.md), [design/components.md](design/components.md), `design/screens.json`.
- References: [architecture](references/architecture.md), [packages](references/packages.md), [decisions](references/decisions.md), [requirements](references/requirements.md).
- Config: `config/workflow.json`, `config/workers.example.json`, `config/integrations.example.json` (local copies `workers.json`, `integrations.local.json` are git-ignored).
- Local, git-ignored working files: `work/` (task queue `work/queue.db`, reports, logs).

## Environments and verification
| Where | Allowed |
|---|---|
| Any Windows computer | Frontend checks only. **Never Java, javac or Maven.** |
| Mac (or Linux where Java is permitted) | Everything, including `bash scripts/verify-mac.sh` |

- Frontend, in `learning-mode/frontend`: `npm run typecheck`, `npm run lint`, `npm run format:check`,
  `npm run i18n:check`, `npm run specs:check`, `npm test`, `npm run build`. In a Linux container: `bash scripts/test-frontend.sh`.
- Run locally: `bash scripts/deploy/up.sh services|tools|free-api|movie|all|down` (site :3000, API :8081).
- Decisions: `references/decisions.md`; owner requirements: `references/requirements.md`.
