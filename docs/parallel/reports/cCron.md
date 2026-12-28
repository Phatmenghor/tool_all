# cCron: cron engine correctness fixes

1. Yearly calc: frequency() in core/a-analyze.ts now uses exactly 365 days (perDay = total/365); countTool year span in tools/calculators.ts also 365 days; limit text in validation-more.ts updated (EN/KH). Label "exact, next 365 days" now true: */12 -> 43800. Test a04 updated to 2190 (365 x 6, independent arithmetic) plus Per day 6.
2. cron-unsafe-command-detector: scope stays "unsafe" by design; it now appends a bilingual note counting secret/sensitive-variable lines (DB_PASSWORD=, --token=, -pPASS) and points to the hardcoded secret detector (tools/reliability.ts).
3. cron-tz-configuration-generator: OnCalendar now real, from toOnCalendar(cron, zone) (tools/timezones-more.ts).
4. crontab-root-configuration-generator: User option removed for root, sample no longer sets it (tools/crontab-more.ts).
5. conflict vs overlapping detector: report now states the mode (same-minute vs within N min window); conflict sample uses near-miss runs (validation-more.ts).
6. "Year: 0": caused by options summary, already handled by cFix (options-summary.test.ts); no engine change.

Verified: vitest src/tools/client/cron 35 files / 3950 tests pass; tsc --noEmit clean; expected-outputs.json regenerated via capture script.
Recapture slugs: cron-execution-frequency-calculator, cron-executions-per-{hour,day,week,month,year}-calculator, cron-execution-frequency-analyzer, cron-unsafe-command-detector, cron-tz-configuration-generator, crontab-root-configuration-generator, cron-schedule-conflict-detector, cron-overlapping-schedule-detector, cron-schedule-frequency-chart-style tools using frequency() (validation-more perYear, parsing summary).

RESULT: done
