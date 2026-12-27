# Cron Tools (Developer Tools -> Cron Tools)

Subcategory `cron-tools` under `developer-tools`: **567 new tools** in 21 groups, plus 3 link entries (existing or sibling-family tools that are only linked, never rebuilt or moved). The owner's list is `CRON_TOOLS_SPEC.md`; the machine-readable plan is `cron-tools-manifest.json`; the build brief is `CRON_TOOLS_BRIEF.md`; test evidence is in `CRON_VERIFICATION.md`.

## Groups

| Group                                  | Slug                                            | New tools | Linked | Listed  |
| -------------------------------------- | ----------------------------------------------- | --------- | ------ | ------- |
| Cron Expression Generators             | `cron-expression-generators`                    | 25        | 0      | 25      |
| Common Schedule Generators             | `cron-common-schedule-generators`               | 37        | 0      | 37      |
| Cron Parsing & Explanation             | `cron-parsing-and-explanation`                  | 21        | 1      | 22      |
| Cron Validation & Analysis             | `cron-validation-and-analysis`                  | 26        | 0      | 26      |
| Cron Execution Calculators             | `cron-execution-calculators`                    | 25        | 0      | 25      |
| Cron Time Zone Tools                   | `cron-time-zone-tools`                          | 19        | 0      | 19      |
| Cron Conversion Tools                  | `cron-conversion-tools`                         | 27        | 0      | 27      |
| Crontab Management Tools               | `crontab-management-tools`                      | 29        | 0      | 29      |
| Linux Cron Command Generators          | `cron-linux-cron-command-generators`            | 21        | 0      | 21      |
| Systemd Timer Tools                    | `cron-systemd-timer-tools`                      | 19        | 0      | 19      |
| Docker Cron Tools                      | `cron-docker-cron-tools`                        | 20        | 1      | 21      |
| Kubernetes CronJob Tools               | `cron-kubernetes-cronjob-tools`                 | 18        | 1      | 19      |
| Application Scheduler Tools            | `cron-application-scheduler-tools`              | 35        | 0      | 35      |
| Cloud & CI/CD Scheduler Tools          | `cron-cloud-and-ci-cd-scheduler-tools`          | 22        | 0      | 22      |
| Database Scheduled Job Tools           | `cron-database-scheduled-job-tools`             | 21        | 0      | 21      |
| Scheduled Task & Automation Generators | `cron-scheduled-task-and-automation-generators` | 36        | 0      | 36      |
| Cron Monitoring & Logging              | `cron-monitoring-and-logging`                   | 33        | 0      | 33      |
| Cron Reliability & Security            | `cron-reliability-and-security`                 | 28        | 0      | 28      |
| Cron Visualization & Testing           | `cron-visualization-and-testing`                | 31        | 0      | 31      |
| Cron Troubleshooting Tools             | `cron-troubleshooting-tools`                    | 29        | 0      | 29      |
| Learning & References                  | `cron-learning-and-references`                  | 45        | 0      | 45      |
| **Total**                              |                                                 | **567**   | **3**  | **570** |

Linked tools: `cron-expression-parser`, `kubernetes-cronjob-generator`, `docker-scheduled-cleanup-generator`.

## Modes

All 567 tools are `client` mode: they run entirely in the browser and nothing is uploaded or executed. They are registered as client engines (`CLIENT_SIDE`, engine code = slug). Schedules are simulated: the clock is frozen at 2026-01-15T12:00:00Z for documentation samples (`core/clock.ts`), so next-run output is reproducible. The tools never execute a command, contact a scheduler or read a crontab.

## Standards and safety rules

- Dialects (Vixie 5-field, 6-field, 7-field, Quartz, Spring, Kubernetes, GitHub Actions, GitLab, Jenkins, AWS EventBridge, Azure NCRONTAB, Google Cloud Scheduler, systemd OnCalendar and others) are modelled separately; conversions list what is lost or changes meaning and say plainly when a conversion cannot be done.
- Time zones use IANA names via `Intl`; daylight saving gaps and folds, leap years and month-end schedules are modelled per dialect (a model, not a platform guarantee).
- Generated scripts, crontabs, units and manifests are shown for review; destructive jobs carry a warning block and a dry-run or listing form first. Secrets are never put inline.
- Tools that can carry credentials or webhook URLs are `sensitive: true` (kept out of history and share links).
- Hard caps: 100,000 lines and 5 MB of text, chunked work.

## Where things live

| Part                             | Path (under `shadowtools/`)                                                                                               |
| -------------------------------- | ------------------------------------------------------------------------------------------------------------------------- |
| Typed specs, one module per area | `frontend/src/tools/client/cron/tools/*.ts`, helpers in `cron/core/*`                                                     |
| Groups (EN + KH)                 | `frontend/src/tools/client/cron/groups.ts`                                                                                |
| Official references              | `frontend/src/tools/client/cron/core/links.ts`                                                                            |
| Docs (14 sections, EN + KH)      | `frontend/src/tools/docs/cron/{index,samples,templates}.ts`, `expected-outputs.json`                                      |
| Workspace screens                | `frontend/src/workspace/screens/cron/` (`slug-sets.ts` is generated: 255 editor tools, 28 sensitive tools)                |
| Registries                       | `client/slugs.ts`, `client/index.ts`, `docs/registry.ts`, `workspace/lib/family-samples.ts`, `workspace/lib/sensitive.ts` |
| i18n error keys                  | `frontend/src/i18n/messages/parts/cron-tools-{a,b,c}.{en,kh}.json`                                                        |
| Seed                             | `backend/src/main/resources/db/migration/V75__cron_tools.sql` (generated)                                                 |

## Regenerating

From `shadowtools/frontend`:

1. `node scripts/export-cron-specs.mjs` checks manifest = `groups.ts` = engines, rewrites `slug-sets.ts` and `V75__cron_tools.sql` (`--check` only verifies).
2. `node scripts/capture-cron-outputs.mjs` rewrites `src/tools/docs/cron/expected-outputs.json` (every sample is run twice and must give identical output).
3. `node scripts/generate-client-manifest.mjs` (also runs in `prebuild`).
4. `npx prettier --write` on the generated files.
