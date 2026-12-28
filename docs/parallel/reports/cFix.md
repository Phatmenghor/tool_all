# cFix: shared frontend fixes (source only; nothing rebuilt or recaptured, Java not run)

Checks (through the shared lock): vitest src/workspace + src/components/tools: 614/615 before the last fix; the one failure
(my new Markdown table test) fixed, re-run of the new test files 7/7 passed; `tsc --noEmit` exit 0.

## Fixed
1. Preview default never worked in the running site: result-pane.tsx tested `categorySlug === "cron-tools"`, but that is the
   SUBCATEGORY (category is developer-tools). Now matches either, so cron HTML/SVG results open in the sandboxed Preview tab.
2. Markdown results (text/markdown) now open in Preview too, for every tool except Markdown editors (input/output language
   markdown). New safe converter workspace/lib/markdown-preview.ts (escapes everything first; headings, lists, tables, code,
   bold/italic) shown in the existing script-less sandboxed iframe; the source stays under Raw.
3. "Year: 0" chip: optionSummary (workspace/lib/options.ts) skips a number field at 0 whose help says "0 =" / "0 means".
4. Phone Khmer structured result: key-value rows let the label wrap (Khmer has no spaces so a long label pushed the value out
   as blank) and the value never shrinks; table cells wrap on phone (truncate only from sm up) so message columns are not cut
   (components/tools/key-value-report.tsx).
Tests: workspace/panels/result-preview-default.test.tsx, workspace/lib/options-summary.test.ts.

## Not fixed / not reproduced (need live browser check after rebuild)
- Input/Result segmented control highlighting Input while a result shows: shell logic (workspace-shell.tsx, AppTabs) renders the
  pane from the same state as the highlight, so not reproducible by reading. Recheck after rebuild; capture may be mid-transition.
- V030 phone-kh: second select / Fields textarea missing for 17 datagen slugs: not investigated (needs the running app).
- Descriptions cut mid-word (cron-missed-job-recovery-planner, banking-test-dataset-generator, colour tools): stored data
  (V92 migration), not CSS; tool-card uses line-clamp only.
- Result toolbar order: shared pane already orders Preview, Send to, Download/Copy; differences come from sensitive tools (no Send
  to) and binary results (no Copy). Not changed.
- "Seed: my-job" chip on quartz converters, "Db User"/"Dom" labels, bash highlighter colouring prose in WARNING blocks,
  json-to-excel Rows/Columns Khmer labels: tool-family or data, not changed.
- Khmer prose/report words still English (categoryText lacks them): many already translated since the old captures; recapture first.
- Offline banner in captures: OfflineBanner shows only when navigator.onLine is false, so it is a capture-browser artefact; no change.

## Recapture
Cron tools with HTML/markdown output (all cron visual tools: misfire-simulator, schedule-calendar, schedule-timeline,
retry-simulator, cron-job-duration-simulator, cron-leap-year-schedule-tester, boundary-date tester, business-day tester,
concurrent execution simulator, daily/weekly/yearly schedule visualizers, DST simulator, scheduled-* generators), the 7 data
reference tools (data-anonymization, data-masking, data-pseudonymization, database-fixture, database-seeding, datafaker-library,
data-generation-best-practices), failure-rate/success-rate/long-running log tools (Year chip), and phone-kh: crontab-analyzer,
crontab-file-configuration-analyzer, crontab-linter, crontab-validator, docker-cron-troubleshooting-tool, systemd-timer-validator,
json-to-messagepack, json-to-excel.

RESULT: done
