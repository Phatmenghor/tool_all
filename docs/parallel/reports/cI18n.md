# cI18n report

i18n:check (en.json/kh.json): PASS, 4650 keys. No UI message gaps found.

## Fixes (cron report engines, Khmer)
- core/c-log.ts: `table()` now translates its column headings in Khmer (KH_HEAD dictionary, exported `khHeader`); `fmtSeconds` uses Khmer units (min/s/h/d).
- core/c-viz.ts: `htmlTable` (all viz tools) translates headings via `khHeader`.
- tools/monitoring-b.ts: runtime calculator "suggested timeout" uses fmtSeconds (was fixed "s").
- tools/visualization-c.ts: duration simulator row labels and "min" in Khmer.
- tools/parsing.ts: shared `head()` (Expression/Dialect lines) and list-value-inspector "items / distinct values" in Khmer.
- tools/calculators-more.ts: schedule-capacity-calculator and resource-usage-estimator fully bilingual.
- tools/validation-more.ts: schedule-gap-analyzer, schedule-coverage-analyzer, execution-frequency-analyzer, overlapping/conflict detectors (summary, "same minute", "min") bilingual.

## Tests
vitest src/tools/client/cron: 3948 pass, 2 fail, neither from my edits:
- a04-known-answers (execution-frequency-calculator "Per year:" text): from another worker's uncommitted edit in tools/calculators.ts.
- docs.test overlapping-schedule-detector basic: another worker added a "Counting only runs..." line in validation-more.ts; the captured doc example is stale (needs recapture of the doc example, not editing the expected value by hand).
Also: scripts/with-lock.sh is modified in the working tree and currently has a syntax error at line 24 (`2>/dev/null; do`); whoever owns it should fix it.

## Not fixed / open
- Other cron tools whose prose is hardcoded English (not via say/T) beyond tables: monitoring-report-generator title, relative-path/missing-newline detector titles, log-viewer/log-analyzer titles, error analyzers body text. Headings/tables are now Khmer; titles/prose need a further pass.
- "raw HTML source shown" for duration-simulator and leap-year-tester (text/html results shown as text in a Khmer capture): UI issue for cFix (result-pane html preview).
- Most V001-V011 (non-cron) report engines were not touched.

## Recapture slugs (after rebuild)
cron-job-execution-order-generator, cron-job-runtime-calculator, cron-job-runtime-overlap-calculator, cron-list-value-inspector, cron-log-analyzer, cron-log-viewer, cron-long-running-job-detector, cron-job-duration-simulator, cron-leap-year-schedule-tester, cron-schedule-capacity-calculator, cron-resource-usage-estimator, cron-schedule-gap-analyzer, cron-schedule-coverage-analyzer, cron-schedule-conflict-detector, cron-overlapping-schedule-detector, cron-execution-frequency-analyzer, cron-monitoring-report-generator, cron-overlapping-execution-detector, cron-privileged-execution-detector, cron-relative-path-detector, cron-missing-newline-detector, cron-*-error/failure/exit-code/security analyzers (invalid-user, lock-error, not-running, timeout, kubernetes, logging-error, failure, exit-code, security, permission, quartz, path), plus every cron tool using head() (parsing.ts inspectors).

RESULT: done
