# Cron engine verification handoff

The status filter selected 431 Developer Tools in the Cron Tools subcategory. All 431 are **NOT TESTED** in this run. Vitest never started. No engine fixes were made.

The [per-tool CSV](codex-cron-tools.csv) records one row per selected slug. Six new files in `learning-mode/frontend/src/tools/client/cron/__tests__` contain 383 per-tool fixtures. The other 48 tools have independent cases in the existing `k4-known-answers.test.ts`. The inventory check found exactly 431 unique slugs and zero overlap with the 80 verified A04 slugs. The TypeScript parser accepted all six new files.

The cases check selected output properties. For example, the concurrency simulator should start 48 jobs and skip 96 over a UTC day when a 25-minute job is scheduled every 10 minutes with overlap forbidden. Kubernetes generator cases parse the returned YAML and check fields at their Kubernetes API paths. Some command and reference fixtures check only an expected command or passage. Review those matches in context before assigning a verdict.

Git Bash exited during initialization with Win32 error 5 in `CreateFileMapping`. The request to run the shared-lock command outside the sandbox was rejected because the approval request failed.

From `learning-mode/frontend`, run the scoped suites under the shared lock:

```bash
bash ../../scripts/with-lock.sh codex-cron -- npx --no-install vitest run --maxWorkers=1 \
  src/tools/client/cron/__tests__/codex-cron-{1,85,169,252,331,411}.test.ts \
  src/tools/client/cron/__tests__/k4-known-answers.test.ts
```

Investigate failed assertions against the intended tool behavior and update the CSV with the observed per-tool verdicts. The reports and the six test files listed above are the only batch changes.

## Review of the supplied run

The supplied run recorded 397 passes and 35 failures. The changes below affect the six Codex test files, the Nginx templates in `automation-c.ts`, the default report query in `database-more.ts`, and the dependency defaults in `systemd.ts`. All revised cases await execution.

- **cron-to-google-cloud-scheduler-converter** — The five-field input inherited the Quartz sample dialect. Select automatic detection and retain the exact schedule. Revised case unrun.
- **rust-cron-scheduler-generator** — The Rust template uses cron::Schedule. Check the seconds field, weekday schedule and next-occurrence iterator. Revised case unrun.
- **aws-lambda-scheduled-trigger-generator** — SAM declares the enabled six-hour trigger on the function and synthesizes invocation permission. Revised case unrun.
- **database-scheduled-report-generator** — The PostgreSQL engine used SELECT 1 when the declared default groups public.events by day. Aligned the omitted-query fallback with the option default and added separate checks for the default and a custom query. Revised case unrun.
- **scheduled-file-upload-generator** — The upload uses rsync over SSH. Check remote destination and transfer direction. Revised case unrun.
- **scheduled-directory-backup-generator** — Directory backup publishes incremental rsync snapshots. Check predecessor linking and final rename. Revised case unrun.
- **scheduled-report-generator** — The report command produces the mail body. Check capture and delivery. Revised case unrun.
- **scheduled-network-connectivity-check-generator** — TCP endpoints require a port probe. Check bounded connection and failure handling. Revised case unrun.
- **scheduled-nginx-start-generator** — Unconfirmed start previously logged completion without performing the action. The generator now logs the skip immediately. Check both the bound unit and skip. Revised case unrun.
- **scheduled-nginx-stop-generator** — Stopping requires confirmation. Check the selected unit and commented stop command. Revised case unrun.
- **scheduled-nginx-restart-generator** — Unconfirmed restart previously logged completion without performing the action. The generator now logs the skip immediately. Check both the bound unit and skip. Revised case unrun.
- **scheduled-nginx-reload-generator** — Reload is enabled directly. Check the resolved unit and active command. Revised case unrun.
- **scheduled-data-retention-generator** — Retention protects the newest five then compares modification timestamps against the cutoff. Revised case unrun.
- **cron-long-running-job-detector** — 3130 seconds is formatted using minutes and seconds. Check the complete offending run. Revised case unrun.
- **cron-monitoring-script-generator** — The monitor uses find modification age. Check threshold and failure exit. Revised case unrun.
- **cron-file-permission-analyzer** — Mode 777 grants every user write access. Check the file, severity and finding. Revised case unrun.
- **cron-job-dependency-generator** — Dependencies are explicit arguments. Check two named pipeline edges. Revised case unrun.
- **cron-daily-schedule-visualizer** — The daily HTML table must show one occurrence at minute 17 in hour 04. Revised case unrun.
- **cron-weekly-schedule-visualizer** — The weekly HTML table must place the only Thursday run at hour 04. Check all 24 bins. Revised case unrun.
- **cron-monthly-schedule-visualizer** — The monthly HTML table must place the only January 15 run at hour 04. Check all 24 bins. Revised case unrun.
- **cron-yearly-schedule-visualizer** — February 2026 has 28 days. Check the run and active-day counts in the HTML row. Revised case unrun.
- **cron-execution-heatmap** — Two weeks yield exactly two Thursday occurrences at hour 04 and zero elsewhere in that row. Revised case unrun.
- **cron-multiple-job-timeline** — Axis labels are clock ticks. The accessible table associates each job with its expression and occurrence count. Revised case unrun.
- **cron-error-analyzer** — The analyzer groups two matches and cites the first one, exit status 127 on line two. Revised case unrun.
- **cron-job-not-running-analyzer** — The access denial occurs on the second input line. Check the diagnosis and evidence together. Revised case unrun.
- **cron-time-zone-error-analyzer** — The same wall-clock midnight occurs seven hours earlier in Phnom Penh. Check both UTC instants and signed difference. Revised case unrun.
- **cron-job-lock-error-analyzer** — Two lock symptoms are grouped under the first evidence line. Check the diagnosis and count. Revised case unrun.
- **linux-crond-service-reference** — The worked example probes both distribution-specific daemon units using is-active. Revised case unrun.
- **cron-vs-fixed-delay-scheduler** — The comparison describes delay from the previous end. Check both start rules together. Revised case unrun.
- **cron-job-debug-script-generator** — The debug wrapper captures both streams and preserves the wrapped exit status without requiring xtrace. Revised case unrun.
- **systemd-timer-dependency-generator** — The engine dropped the declared network ordering and activation defaults when options were omitted. Fixed the fallback, preserved explicitly empty inputs and asserted both directives on the default sample. Revised case unrun.
- **docker-cron-troubleshooting-tool** — The fixture reports a Docker daemon connection failure. Check the diagnosis, evidence line and match count. Revised case unrun.
- **spring-scheduling-thread-pool-generator** — The selected output is Spring Boot properties. Check pool size and thread prefix. Revised case unrun.
- **spring-distributed-scheduler-configuration-generator** — The selected strategy emits configuration guidance. Check mutual exclusion and the required lock lifetime. Revised case unrun.
- **kubernetes-cronjob-configmap-generator** — The declared input is configName. Retain the exact ConfigMap volume reference assertion. Revised case unrun.
