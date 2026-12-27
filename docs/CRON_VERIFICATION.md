# Cron Tools: verification

Run on the development Mac (Node, Java with Maven offline). Everything below was actually executed unless it is listed under "Not verified".

## Gates (shadowtools/frontend)

| Gate | Result |
|---|---|
| `npx tsc --noEmit` (filtered to cron, workspace, i18n, docs) | no errors |
| `npx eslint` on `client/cron`, `client/docker`, `docs` and `workspace/screens` with `--max-warnings 0` | clean |
| `npx prettier --check` on the Cron files | clean |
| `npm run i18n:check` | passed, 4511 keys (en = kh) |
| `npx vitest run src/tools/client/cron src/tools/client/docker src/tools/docs --maxWorkers=2` | 37 files, 2533 tests passed, 0 failed |
| `cron/__tests__/contract.test.ts` (no `CRON_ONLY` filter) | all pass, none skipped: manifest = `groups.ts` = registered engines (567 tools, 21 groups, 3 links), bilingual specs, every `related` slug and `refs` key exists, exactly 2 samples per tool, both samples run and are deterministic, no slug in two client categories |
| `cron/__tests__/docs.test.ts` | pass: 567 docs with all sections in EN and KH, unique overview and when-to-use texts, doc fields 1-to-1 with option specs, captured outputs equal the real engine, slug sets generated correctly |
| `export-cron-specs.mjs --check` | consistent: 567 tools, 3 links, 21 groups |
| `capture-cron-outputs.mjs` | 1134 outputs (567 tools x 2), each run twice under the frozen clock (2026-01-15T12:00:00Z), no difference |

Workspace slug sets (generated): 255 editor tools, 28 sensitive tools.

## Backend (shadowtools/backend, `mvn -q -B -o -Dtest=...`)

| Test | Result |
|---|---|
| `CronSeedApiTest` | 3 of 3 pass (567 tools seeded, 21 groups, EN and KH translations, 3 links including `docker-scheduled-cleanup-generator` created by V74) |
| `CategoryApiTest` | 19 of 19 pass (the page loop was raised from 50 to 200 pages because the catalog now exceeds 5000 tools) |

## Fixes made in phase 2

- Added the 19 reference keys the workers asked for (rfc5545, cronie, Azure and Bitbucket schedules, Vercel, Cloudflare, Celery beat, ShedLock, pgAgent, supercronic, Ofelia, systemd-analyze, Quartz misfire, JDBC and triggers, logrotate, journalctl, systemd.exec, sudoers, run-parts); the iCalendar tools now cite rfc5545.
- The contract test requires 2 samples per tool (the brief says two).
- 13 parsing/inspector tools passed a `from` sample key they do not declare; the key is now only used by the tools that declare the option. `docker-scheduled-container-start-generator` passed a `timeout` it does not declare; fixed.
- Placeholders in `cron-tools-a` use `{{limit}}` (already fixed by worker A, verified).

## Not verified (said honestly in each tool's `limit`)

- **No real cron daemon, systemd, Kubernetes or cloud scheduler was run.** Schedules are simulated; generated crontabs, units, manifests and cloud configs are checked statically only.
- **Daylight saving behaviour is a model** per dialect, not a platform guarantee. The Jenkins `H` hash uses a stand-in seed. Natural language input is English only.
- **Generated Java, Kotlin, C#, Go, Rust, TypeScript and PHP code was not compiled**; PHP was not syntax-checked (php is absent). shellcheck and pwsh are not installed: shell scripts pass `bash -n`, PowerShell is checked only for balanced quotes and braces.
- **Database SQL** (pgAgent catalogue, Oracle, SQL Server, MySQL) was not run against a database. Vendor limits and release behaviour may change; official URLs were not fetched.
- **No browser run yet:** `scripts/verify-cron-ui.mjs` (4 variants per tool) was written and dry-checked but not executed against a running site.
- **V75 was generated and the H2 test database applies it, but it has not been applied to the Postgres dev database yet.** V75 links `docker-scheduled-cleanup-generator` by slug, so V74 must run first (Flyway version order guarantees it).
- Khmer wording was not reviewed by a native speaker.

## Commands to repeat

```
cd shadowtools/frontend
node scripts/export-cron-specs.mjs --check
npx vitest run --maxWorkers=2 src/tools/client/cron
cd ../backend && mvn -q -B -o -Dtest='CronSeedApiTest,CategoryApiTest' test
cd ../frontend && node scripts/verify-cron-ui.mjs --url http://localhost:3300
```
