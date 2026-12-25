# Handoff to the next computer (written 2026-12-24)

All work from this Mac is on `origin/development` (commit `bb4ed30`, nothing ahead), plus a few docs
(`docs/AGY_PROGRESS_*.md`, `docs/API_VERIFICATION.md`, `docs/UUID_VERIFICATION.md`) that were still
uncommitted when this file was written. Nothing was ever pushed to `main`. Every job on this Mac was stopped.

## 1. Set up the new computer (first time only)

Needs Docker Desktop, Git, Node 24, Java 25 (or run Maven through docker), Claude Code, Codex CLI and
Antigravity (`agy`) logged in to their own accounts.

```bash
git clone https://github.com/Phatmenghor/tool_all.git && cd tool_all && git checkout development
# if the repo already exists: git checkout development && git pull origin development
```

`.env` is tracked in git (development-only values, by the owner's decision), so it arrives with the clone.

```bash
docker volume create tool_all_shadowtools-pg && docker volume create tool_all_movie-storage
bash scripts/services/postgres.sh start
for db in movie shadowtools shadowtools_free; do docker compose -f services/postgres.yml --env-file .env exec -T postgres psql -U postgres -c "CREATE DATABASE $db"; done
bash scripts/deploy/up.sh services
# create the ShadowTools media key as described in HANDOFF.md, then:
cd shadowtools/frontend && npm ci
```

**Flyway warning.** Migrations present: V59-V62, V64-V67, V69. **V63 (Encryption & Hashing) and V68 (Color
Tools) do not exist yet.** Do NOT start the backend against a database that already ran V64+ before V63 and
V68 exist, or Flyway will refuse the lower-numbered migrations. On a fresh database, either write V63 and V68
first, or set `spring.flyway.out-of-order=true` for development only.

## 2. Where every tool family stands

"Agent-reported" means a worker said so; nothing below was re-run by the lead unless it says verified.

| Family | Tools | Migration | State |
|---|---|---|---|
| JSON, data formats, nginx | 103 / 29 / 115 | V56-V58 | done, verified earlier |
| XML | 106 | V59 | done, verified (engines, docker, 408/424 browser; 3 tools need file/option input) |
| YAML | 146 | V60 | done, 584/584 browser; 18 docker checks started, result not recorded: rerun `bash scripts/verify-yaml-tools.sh --native --docker` |
| SQL | 253 | V61 | done, 1,004/1,012 browser; `excel-to-sql`, `csv-to-sql-inserts` need file upload; real PostgreSQL/MySQL/MariaDB runs NOT done |
| Free APIs (own subcategory) | 1 | V66 | done, applied to the old Mac DB |
| Other Dev Tools removed | - | V67 | written, category tests pass except one count that follows other families' counts |
| Encoding & Decoding | 263 | V62 | agent-reported complete, lead check pending (`docs/ENCODING_VERIFICATION.md`) |
| UUID & ID Generators | 280 | V65 | agent-reported COMPLETE (`docs/UUID_VERIFICATION.md`), lead check pending |
| API Tools | 569 owned (+10 shared) | V69 | agent-reported DONE (`docs/API_VERIFICATION.md`), lead check pending |
| JWT Tools | 251 | V64 | agent-reported done: 1,426 JWT tests, 51 backend tests pass (1 skipped waiting on V63); `docs/JWT_VERIFICATION.md` |
| Encryption & Hashing | 299 | **V63 missing** | PARTIAL: engines exist (hash, symmetric, asymmetric, password, otp-pq, keygen, certs, token, fileenc, analysis, reference); NOT done: `slugs.ts` key, `client/index.ts` wiring, `sensitive.ts`, docs generator and EN+KH docs, screens, i18n parts, seed, tests for the later engines |
| Color Tools | 386 | **V68 missing** | PARTIAL: core, `pick`, `convert`, `palette`, `mix`, `gradient` written; NOT done: a11y, image, css, theme, analyze, charts, io, learn tools, screens, docs, i18n, manifest tweaks, seed, re-parenting `color-tools` under Developer Tools, test updates |

## 3. What the lead (Claude Code on the new computer) must do, in order

1. Read `docs/CODEX_ENGINEERING_RULES.md`, `docs/FRONTEND_STANDARDS.md`, each `docs/*_TOOLS_BRIEF.md` and each `docs/AGY_PROGRESS_*.md`.
2. Finish the two partial families with workers (section 4).
3. Repo-wide gates, fix what other families broke (last full run: tsc 61 diagnostics outside JWT, eslint 10 errors / 75 warnings, vitest 7 failed of 5,542 incl. the `calc-units-color-qr` golden file, Prettier failures in a few files):
   `npx tsc --noEmit`, `npx eslint src --max-warnings 0`, `npx prettier --check .`, `npm run i18n:check`,
   `npx vitest run --maxWorkers=2` (frontend); `mvn -o test` (backend, full suite; fix stale count tests: `CategoryApiTest` developer-tools count and implemented-tools total depend on which migrations exist).
4. Back up the DB (`pg_dump` into `backups/`), rebuild the stack (`bash scripts/deploy/up.sh tools`), confirm Flyway applied everything.
5. Docker checks the workers could not run: compile the generated C#, Kotlin, Go, PHP, Rust and PowerShell code (UUID code generators, API cURL and API code generators), the YAML toolchain checks, and real PostgreSQL / MySQL / MariaDB runs for generated SQL.
6. Real-browser checks, one script per family (`shadowtools/frontend/scripts/verify-*-ui.mjs`: xml, yaml, sql, encoding, jwt, uuid, api, crypto, color), 4 layouts each (desktop/phone x English/Khmer x light/dark). Every tool's Sample button must work.
7. Hand-check the file-input tools that scripts cannot drive, then write `docs/VERIFICATION_REPORT.md` with real counts and honest limits.
8. Do not commit or push unless the owner asks (the owner's own script commits and pushes).

## 4. Worker commands (one worker per family, never two on the same family)

Use the account limits: Claude and Codex have 5-hour windows; `agy usage` shows Antigravity's two pools
(Gemini, Claude/GPT). `bash scripts/agent-status.sh --watch` shows all workers.

Codex CLI (Encryption & Hashing):
```bash
codex exec -s workspace-write -C "$PWD" "Read docs/CRYPTO_TOOLS_BRIEF.md, docs/CODEX_ENGINEERING_RULES.md and docs/AGY_PROGRESS_CRYPTO.md, check what is on disk, and finish the Encryption & Hashing task: the NOT-done list in HANDOFF section 2 of docs/HANDOFF_NEXT_COMPUTER.md, including V63. Rules: no git write commands, never push, no .env printing, no docker, wrap heavy commands (tsc, vitest --maxWorkers=2, eslint, mvn) so only one runs at a time, keep docs/AGY_PROGRESS_CRYPTO.md current, never fake results, final report with counts and honest limits."
```

Antigravity (Color Tools), Gemini or Claude model:
```bash
agy -p "Read docs/COLOR_TOOLS_BRIEF.md and docs/AGY_PROGRESS_COLOR.md, check what is on disk, and finish the Color Tools task (the NOT-done list in docs/HANDOFF_NEXT_COMPUTER.md section 2), including V68 and re-parenting color-tools under developer-tools with all tests updated. Rules: no git write commands, never push, no .env printing, no docker, one heavy command at a time, keep docs/AGY_PROGRESS_COLOR.md current, never fake results, final report with counts and honest limits." --model gemini-4-neon-high --mode auto --sandbox
```

## 5. One-paste prompt for Claude Code on the new computer

```
Read docs/HANDOFF_NEXT_COMPUTER.md first, then continue all remaining work until everything is complete.
You are the lead. Start the Encryption & Hashing job on Codex CLI and the Color Tools job on Antigravity
(commands in section 4), monitor them with scripts/agent-status.sh, and alert me when any worker hits a
limit so I can swap accounts. While they run, do lead verification of the finished families (Encoding, UUID,
API, JWT) as in section 3. Do not commit, push, or switch branches; leave everything as uncommitted edits on
the development branch. Never read or print secrets. Be honest about what is verified and what is not, and
finish with the report described in section 3.
```
