# Project memory (shared by Claude, Codex CLI and Antigravity)

Session start: run `bash scripts/resume.sh`, read `docs/CHECKPOINT.md` (the short current state), then this file for
rules and the map. Save progress with `bash scripts/checkpoint.sh` after every finished task. Detailed history is in
`docs/HISTORY.md`. Keep this file short and factual; details live in the linked docs.
Last updated: 2026-12-27 by Claude.

## What this is

Monorepo `tool_all`, branch `development`. `shadowtools/` is the product: Spring Boot 3.5 / Java 25 backend,
Next.js 16 frontend (all tools run in the browser: "client" mode), `free-api/` and `testing/`.
`movie/`, `resource-storage/`, `services/` (Postgres, Redis, storage) and `scripts/` support it.
Still in development, not production. `.env` holds dev values only and stays out of git (`git-push.sh` resets it).

## Rules that always apply

- Words: "category / subcategory / group" (never "catalog"). Every tool lives in one subcategory.
- Follow the existing structure and the shared components. Standards: `docs/FRONTEND_STANDARDS.md`,
  `docs/CODEX_ENGINEERING_RULES.md`. New tool families: `docs/ADD_A_TOOL.md`.
- Every tool: English and Khmer text, two samples that run, honest limit text, bilingual docs, tests.
- Safety: tools only generate or analyse text and never run commands. Destructive output (force push, `rm`,
  prune, hard reset) needs a warning, a preview and an explicit confirm option. Never print or log tokens,
  passwords or private keys. Never default to disabling TLS checks. No credentials inside URLs.
- Read time only through each family's `core/clock.ts` `now()` so samples stay reproducible.
- Honesty: say "not verified" where nothing was run. Do not call work done without running it.
- Do not commit or push unless the user asks. `bash git-push.sh` commits everything and pushes (the user runs it).

## Standing requirements from the owner

- Keep building developer tool families (spec lists the owner pastes): reuse existing tools (link them, never duplicate),
  client-side where possible, English and Khmer, docs with examples, real browser tests, honest verification report.
- Subcategory structure under Developer Tools; Free APIs and "Other Dev Tools" are handled as agreed in the category plan.
- Use several agents in parallel but give each its own files; Codex CLI and Antigravity may build, Claude reviews.
- Prefer saving progress over waiting: long jobs run detached (`scripts/job.sh`), progress goes to `docs/CHECKPOINT.md`.
- When an account hits its limit, hand over by checkpoint; the next account runs `bash scripts/resume.sh` and continues.

## Machine limits (16 GB MacBook)

One heavy job at a time. Wrap tsc, eslint, vitest, prettier, mvn, browser runs and Docker builds:

    while ! mkdir /private/tmp/claude-501/heavy.lock 2>/dev/null; do sleep 5; done; <command>; rmdir /private/tmp/claude-501/heavy.lock

Use `vitest --maxWorkers=2`. The frontend Docker build needs the 5 GB Node heap set in `shadowtools/frontend/Dockerfile`.
Check the AI accounts with `bash scripts/ai-usage.sh --watch` (bars show what is left; 0% = ended).

## Where things are

| Need | Where |
|---|---|
| Rebuild and start the apps | `bash scripts/deploy/up.sh tools` (services first: `... up.sh services`); site `http://localhost:3000`, API `:8081` |
| New computer | `bash scripts/setup.sh`, then `docs/HANDOFF_NEXT_COMPUTER.md` |
| Tool families | `shadowtools/frontend/src/tools/client/<family>/`; docs in `src/tools/docs/<family>/`; seed in `backend/.../db/migration/V*.sql` |
| Per-family notes | `docs/<FAMILY>_TOOLS.md`, `<FAMILY>_VERIFICATION.md`, `AGY_PROGRESS_<FAMILY>.md` |
| Psql | `docker compose -f services/postgres.yml --env-file .env exec -T postgres psql -U postgres -d shadowtools` |

## Status

| Family | New tools | Migration | State |
|---|---|---|---|
| Nginx, XML, YAML, SQL, Encoding, Crypto, JWT, UUID, Color, API, Data Generators | built earlier | up to V71 | done, pushed |
| URL | 407 | V72, V73 | built, deployed once, browser matrix 1,686 of 1,748 passed; fixes since then are source-only until the next rebuild |
| Docker | 670 | V74 | built, tests pass, not yet applied to Postgres or checked in a browser |
| Cron | 567 | V75 | same |
| Git | 870 | V76 | same |

Code is committed and pushed (`83d6b42b`). Not yet committed: migration V77, the memory/resume/job scripts and docs, and `scripts/claude-statusline.sh`.

## Open work (in order)

1. Finish the rebuild (`up.sh tools`, log in `/private/tmp/claude-501/s/*/scratchpad/up-all4.out`), then check
   Flyway V74 to V76 applied and the tool counts per subcategory in Postgres (expected 407, 670, 567, 870).
2. Browser checks, one family at a time, with `scripts/verify-<family>-ui.mjs` (4 variants: desktop EN light,
   desktop KH dark, phone EN dark, phone KH light). Fix real failures; slow the runs down for rate limits.
3. URL leftovers: re-run the short-link tools after the rebuild, confirm `/s/<code>` sends `Referrer-Policy: no-referrer`,
   and append the matrix results to `docs/URL_VERIFICATION.md`.
4. Run the whole frontend vitest suite twice in a row (needs 4 GB free), plus the backend tests.
5. Known unverified (see each `*_VERIFICATION.md`): nothing run against real Docker, cron daemons, systemd,
   Kubernetes, GitHub or GitLab; generated Java, Kotlin, C#, Go, Rust and PHP not compiled; Khmer wording not
   reviewed by a native speaker; free-api UI sweep and external image/video providers from `HANDOFF.md` still open.
6. Ask the user before pushing anything.

## Working with several agents

Give each agent separate files. One integration agent owns the shared registries (`slugs.ts`, `client/index.ts`,
`docs/registry.ts`, `family-samples.ts`, `screens/index.ts`, `sensitive.ts`, both `client-manifest.json`, i18n part
index). Workers write progress to `docs/AGY_PROGRESS_<FAMILY>.md` so a stopped agent can be resumed. When a usage
limit hits (Claude 5-hour or weekly, Codex, Antigravity), save progress there, swap the account and resume.

### Permanent execution rules (user, 2026-12-29)
- Run 6-10 concurrent agents whenever independent work and machine resources (CPU, RAM, swap) allow; check all three Codex profiles.
- A new or switched account restores this strategy first: check live workers, release abandoned tasks, then dispatch.
- Give new work to a worker as soon as one finishes; replace terminated workers; never leave an eligible independent task waiting.
  Headless claude is not signed in, so the lead session dispatches Claude agents from docs/parallel/dispatch.json.
- One owner per file; serialize only real dependencies and heavy jobs (scripts/with-lock.sh). Keep valid evidence; retest only what changed.
- Progress updates state the active workers, their assignments and why any capacity is idle.
