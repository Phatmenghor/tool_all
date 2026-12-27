SKELETON READY
# Cron Tools progress
(Agent A: replace the first line of your section with `SKELETON A READY: <files>` once the shared engine in core/ (cron-parse, cron-next, cron-explain, cron-dialects, cron-common) is published.)

## E (integration) - PHASE 1 done
Done:
- `client/cron/groups.ts`: 21 groups (EN+KH), 567 new tools + 3 links, `REUSED_EXISTING`, `CRON_SLUGS`, `GROUP_OF`, `dbGroupSlug` (prefix `cron-` unless the slug already starts with `cron`, so every group keeps its slug).
- Skeleton `client/cron/`: `core/{spec,errors,chunk,fields}.ts` (error keys under `cronTools.errors`), `core/links.ts` (E-owned official references: man-crontab-5, systemd-time, quartz-crontrigger, spring-scheduling, k8s-cronjob, github-actions-schedule, eventbridge-*, azure-ncrontab, cloud-scheduler, pg-cron, mysql-events, oracle-scheduler, windows-task-scheduler, iana-tz, ...; append-only: list needed keys in your section and E adds them), and **`core/clock.ts`**: every tool that needs "now" MUST call `now()` from `core/clock.ts` (never `Date.now()` / `new Date()`); docs samples, tests and the capture script run under `withFrozenNow()` at `FIXED_NOW` = 2026-01-15T12:00:00Z (a Thursday). capture-cron-outputs.mjs runs every sample twice and fails on a different second result, so a tool that reads the real clock is caught.
- 21 stub modules in `tools/`, export names and owners:
  - A: generators.ts `generatorTools`, schedules.ts `scheduleTools`, parsing.ts `parsingTools`, validation.ts `validationTools`, calculators.ts `calculatorTools`, timezones.ts `timezoneTools`, conversion.ts `conversionTools`
  - B: crontab.ts `crontabTools`, linux.ts `linuxTools`, systemd.ts `systemdTools`, docker.ts `dockerCronTools`, kubernetes.ts `kubernetesTools`, apps.ts `appTools`, cloud.ts `cloudTools`, database.ts `databaseTools`
  - C: automation.ts `automationTools`, monitoring.ts `monitoringTools`, reliability.ts `reliabilityTools`, visualization.ts `visualizationTools`, troubleshooting.ts `troubleshootingTools`, learn.ts `learnTools` (C may add learn-a.ts etc. and spread them in learn.ts)
  `index.ts` merges all into `CRON_TOOLS` / `CRON_ENGINES`.
- Registered `cron-tools`: `slugs.ts` (567), `client/index.ts`, `docs/registry.ts` (`CRON_DOCS`), `family-samples.ts`, `screens/index.ts` + `workspace/screens/cron/{index,slug-sets}.ts`, `workspace/lib/sensitive.ts` (`CRON_SENSITIVE_SLUGS`, derived from `sensitive: true` on specs: DB credentials, webhook URLs, tokens, API keys, SMTP passwords), i18n parts `cron-tools-{a,b,c}.{en,kh}.json`, both `client-manifest.json` (5147 engines).
- Docs `tools/docs/cron/{index,samples,templates}.ts` + empty `expected-outputs.json`.
- Scripts: `export-cron-specs.mjs` (`--check`; writes `V75__cron_tools.sql` + `slug-sets.ts`), `capture-cron-outputs.mjs`, `verify-cron-ui.mjs` (env CRON_TOOLS_CHROME / CRON_TOOLS_PLAYWRIGHT_CORE), `load-cron-ts.mjs`.
- Tests: `backend .../feature/CronSeedApiTest.java` (needs V75; not run), `client/cron/__tests__/contract.test.ts` with `CRON_ONLY=prefix,...`.
- Gates (cron files): tsc has no error in cron, workspace or i18n files (the repo-wide tsc currently shows errors in `client/docker/*` files that agents are still writing); eslint, prettier --check, i18n:check green.

## Manifest update (coordinator decision)
`docker-scheduled-cleanup-generator` is a NEW tool of Docker Tools only (V74, group docker-cleanup-and-maintenance). Cron now has 567 new tools and 3 links (cron-expression-parser, kubernetes-cronjob-generator, docker-scheduled-cleanup-generator, listed in the Docker Cron Tools group). `groups.ts`, `slugs.ts` (567), both client-manifest.json, `CronSeedApiTest` (567 / 3 links) and the contract test are refreshed. V75 must run after V74 because it links the Docker tool by slug (guarded insert); CronSeedApiTest therefore needs the whole migration chain, which Flyway provides. The Kubernetes group stays at 18 tools + 1 link (`kubernetes-cronjob-time-zone-generator` is only in Time Zone Tools).

## A (engine + 180 tools in generators/schedules/parsing/validation/calculators/timezones/conversion)
SKELETON A READY: core/cron-dialects.ts core/cron-parse.ts core/cron-zone.ts core/cron-next.ts core/cron-format.ts core/cron-explain.ts core/cron-common.ts (engine tested by `__tests__/a-engine.test.ts`, 41 tests green: man 5 crontab, Quartz tutorial, EventBridge/k8s/Azure/GitHub/Jenkins/systemd vectors, minute-by-minute cross check in 7 zones, DST gap/fold, hostile input)

Engine API for B and C (import from `../core/...`; never edit these files, ask A):
- `cron-parse.ts`: `parseCron(text, dialect|"auto", {seed?}) -> {ok, kind:"cron"|"reboot"|"rate"|"at", dialect, cron?: Cron, issues: Issue[], rateMs?, at?}`; `Issue = {severity, code, field?, msg:[en,kh]}`; `parseOnCalendar(text)` (systemd OnCalendar -> Cron model); `detectDialect(text)`; `Cron.fields.{second,minute,hour,dom,month,dow,year}` with `values[]` (dow canonical 0=Sunday..6), `domX`, `dowX`, `tz`, `macro`.
- `cron-dialects.ts`: `DIALECTS[id]` (unix cron6 quartz spring k8s github gitlab jenkins eventbridge azure gcp) with rules, macros, dst policy, notes.
- `cron-next.ts`: `nextRuns(cron, fromMs, count<=1000, {zone, dst?, maxYears<=100})`, `prevRuns`, `runsBetween`, `countRuns(cron, fromMs, toMs, opts)`, `dayMatches`, `daySlots`. Runs carry `{utc, local, offset, flags}`. Default DST behaviour per dialect (Vixie: gap -> right after the jump, fold -> once, wildcard minute/hour -> every pass; Spring/Quartz: gap shifted forward, first fold; Kubernetes: gap skipped; UTC-only dialects: none). Override with `dst:{gap:"skip"|"shift"|"after", fold:"first"|"both"|"once"}`.
- `cron-format.ts`: `convertCron(cron, targetDialect) -> {ok, expressions[], notes[{kind:"lost"|"changed"|"info", msg}], error?}` (honest "cannot convert"), `compress(values,min,max)`, `plainText(cron,key,dialect,avoidStar)`.
- `cron-explain.ts`: `explainCron(cron) -> [en, kh]`, `explainField`, `explainItem`.
- `cron-zone.ts`: `getZone(name)` (IANA via Intl, UTC, fixed offsets) -> `Zone{offsetAt, transitionsIn}`, `wallClock`, `localToInstants` (gap/fold), `isoWithOffset`.
- `cron-common.ts`: option builders (`exprOpt`, `dialectOpt`, `tzOpt`, `fromOpt`, `countOpt`, `langOpt`, `strOpt/numOpt/boolOpt/selOpt`), `loadCron(opts, text, defDialect)` (expression + dialect + zone + from + language, throws translated errors), `parseLine` (crontab line with a command), `exprLines`, `fmtRun/runList/duration/fmtInstant`, `intervalStats`, `shiftSchedule(cron, deltaMinutes)` (shift time of day between zones).
- Error key added in `cron-tools-a.{en,kh}.json`: `cronTools.errors.engine` (`{{message}}`); I also changed E's `{limit}`-style placeholders to `{{limit}}` (the translator only replaces double braces).
- Never read the clock directly: use `now()` from `core/clock.ts` (done in `loadCron`).

Link keys wanted in core/links.ts (E): `rfc5545` (iCalendar RRULE, https://www.rfc-editor.org/rfc/rfc5545), `cronie` (cronie project / CRON_TZ, https://github.com/cronie-crond/cronie), `croner` is not needed.
STATUS A: ALL 180 TOOLS IMPLEMENTED (generators 25, schedules 37, parsing 21, validation 26, calculators 25, timezones 19, conversion 27). Not yet in the registry: E must wire `generatorTools, scheduleTools, parsingTools, validationTools, calculatorTools, timezoneTools, conversionTools` (the stubs in tools/*.ts already export them under those names).
Tests: `__tests__/a-engine.test.ts` (41), `a-samples.test.ts` (187: spec + both samples run twice, per tool), `a-tools.test.ts` (256: natural language, 8 sources x 11 dialects verified conversions, systemd/RRULE round trips, DST detectors, hostile input incl. 1 MB / NUL / lone surrogates / */0 on every editor tool). Gates on my files: tsc (no errors in A files), eslint --max-warnings 0, prettier --check, i18n:check: all green.
Added core files (A only): a-kit, a-sched, a-analyze, a-valid, a-calc, a-tz, a-gen, a-nl, a-conv, a-conv-run. tools/*-more.ts, *-util.ts are splits of the big modules.
Reference keys used: only existing ones. RRULE/iCalendar tools use `iso-8601` until E adds `rfc5545`.
Unverified: DST models per dialect are models, not platform guarantees; Jenkins H uses a stand-in seed; natural language input is English only; no browser run; the cross-family contract test was not run against the full registry.

## C (automation, monitoring, reliability, visualization, troubleshooting, learning) - IN PROGRESS
Done:
- core: `c-kit.ts` (helpers, quoting, safe paths, tool()), `c-learn.ts` (reference renderer), `c-engine.ts` (adapter over A's cron-parse/cron-next/cron-zone), `c-script.ts` (script generator framework). Error keys `cronTools.errors.c*` in cron-tools-c.{en,kh}.json (uses `{{var}}` interpolation; NOTE for A: cron-tools-a.*.json uses `{limit}` single braces which the translator does NOT interpolate, it needs `{{limit}}`).
- learning: 45 reference pages (`tools/learn-{a,b,c}.ts`, `learn.ts`).
- automation: 36 tools (`tools/automation*.ts`), 115 tests green (bash -n on every script; shellcheck and pwsh are NOT installed, PowerShell is only checked for balanced quotes/braces).
Remaining: monitoring (33), reliability (28), troubleshooting (29), visualization (31), tests, gates.
Reference link keys wanted from E (not yet in core/links.ts): `man-logrotate` https://man7.org/linux/man-pages/man8/logrotate.8.html ; `man-journalctl` https://man7.org/linux/man-pages/man1/journalctl.1.html ; `quartz-triggers` https://www.quartz-scheduler.org/documentation/quartz-2.3.0/tutorials/tutorial-lesson-04.html ; `systemd-exec` https://www.freedesktop.org/software/systemd/man/latest/systemd.exec.html ; `man-sudoers` https://man7.org/linux/man-pages/man5/sudoers.5.html ; `man-run-parts` https://man7.org/linux/man-pages/man8/run-parts.8.html. Pages currently use only existing keys.

### C progress update (after resume)
- DONE: 45 reference pages (c-learn.test 138 tests green), 36 automation tools (115 tests), 33 monitoring tools (tools/monitoring.ts, monitoring-b.ts, monitoring-c.ts; core/c-log.ts, c-logkit.ts; c-monitoring.test.ts green).
- REMAINING: reliability (28), troubleshooting (29), visualization (31), their tests, gates (tsc/eslint/prettier/i18n:check), final report.

A progress update: schedules (34), parsing (21), validation (26), calculators (25) implemented and passing sample tests. Remaining: generators (25), timezones (19), conversion (27), full gates.

## B (crontab, linux, systemd, docker, kubernetes, apps, cloud, database) - DONE (185 tools)
- Counts: crontab 29, linux 21, systemd 19, docker 20, kubernetes 18, apps 35, cloud 22, database 21. All client mode, all with EN/KH texts, two samples, related, refs, sensitive flags where credentials/URLs are taken.
- Files: tools/{crontab,crontab-more,linux,systemd,docker,docker-more,kubernetes,apps,apps-more,cloud,cloud-more,database,database-more}.ts; core/b-*.ts; parts cron-tools-b.{en,kh}.json (23 error keys); __tests__/b-tools.test.ts (778 tests green).
- Gates: tsc clean on my files, eslint --max-warnings 0 clean, prettier clean, i18n:check passed. contract.test.ts could not be run: it fails to load because tools/reliability-b.ts imports a missing ./reliability-c (agent C).
- Engine use: platform dialects go through core/b-dialect.ts (A's parseCron/convertCron). Crontab FILE tools use my b-sched.ts field checker; systemd OnCalendar uses my own b-oncalendar.ts (A's parseOnCalendar is limited).
- Link keys wished for (not in links.ts): azure-devops pipelines schedules, bitbucket pipelines schedules, vercel cron, cloudflare cron triggers, celery beat, shedlock, pgagent, supercronic, ofelia, systemd-analyze, quartz misfire/jdbc docs.
- Unverified: generated Java/Kotlin/C#/Go/Rust/TS/PHP code not compiled; PHP not syntax-checked (php absent); pgAgent catalogue SQL, Oracle/SQL Server/MySQL SQL not run; OnCalendar "~N" semantics; vendor limits may change. Several tool files exceed ~600 lines after prettier.

### C FINAL (all 202 tools implemented)
- learning 45, automation 36, monitoring 33, reliability 28, troubleshooting 29 (22 rule-based analyzers in tools/troubleshooting.ts via core/c-diag.ts + c-diagkit.ts, 7 in troubleshooting-b.ts), visualization/testing 31 (tools/visualization{,-b,-c}.ts, core/c-viz.ts).
- Tests (all green): c-learn+c-monitoring 216, c-automation 115, c-reliability 69, c-troubleshooting 69, c-visualization 71, c-spec 3 (registry check of all 202 slugs: Khmer, refs, related, option descriptions, sample keys, deterministic samples) = 543.
- Gates on my files: tsc clean, eslint --max-warnings 0 clean, prettier clean, i18n:check passed.
- contract.test.ts: 2 failures not caused by C. (1) it requires EXACTLY 3 samples per tool (`toHaveLength(3)`) but the brief says two; A, B and C all have two (first failure: A's cron-expression-generator) - E must decide: change the test to 2 or every family adds a third. (2) CRON_EDITOR_SLUGS / CRON_SENSITIVE_SLUGS (workspace/screens/cron/slug-sets) are empty until E generates them.
- Link keys wanted (E): man-logrotate, man-journalctl, quartz-triggers, systemd-exec, man-sudoers, man-run-parts.
- Several C files exceed ~600 lines after prettier (monitoring-b 1020, reliability-c 1009, monitoring-c 880).

## E phase 2 done (Cron)
Link keys added, 2-sample contract rule, V75 generated (255 editor / 28 sensitive), captures clean, docs.test.ts, CRON_TOOLS.md, CRON_VERIFICATION.md, gates green. See CRON_VERIFICATION.md.
