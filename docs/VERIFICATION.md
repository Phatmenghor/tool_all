# Verification rules (the same for Claude, Codex and Antigravity)

## When is a tool done
A tool is PASS overall only when every applicable check below is PASS with evidence. Engine tests, HTTP 200 or a sample
that runs without error are never enough on their own.

1. Engine correctness: output asserted against an independent answer.
2. Real browser: page opened, realistic input typed, Run pressed, result shown on screen.
3. Output on screen equals the independently expected result.
4. Actions: copy, download, reset, sample; valid, invalid, empty and edge input; loading, success and error states.
5. Desktop, tablet and mobile; English and Khmer; light and dark.
6. Visual review: a person or AI looked at real screenshots (initial and result) and recorded a verdict.
7. No console errors or failed requests; keyboard use works.

Statuses: PASS, FAIL, PENDING, IN PROGRESS, BLOCKED, NOT TESTED, NOT APPLICABLE.

## Evidence files (never edit the .xlsx by hand: it is rebuilt from these)
| File | Written by |
|---|---|
| docs/report/inventory.jsonl | `bash scripts/report/inventory.sh` (rerun when tools change) |
| docs/report/results/ui-<variant>.jsonl | browser runner |
| docs/parallel/reports/<worker>-tools.csv | correctness workers: slug,category,verdict,oracle,note |
| docs/report/visual/<worker>.csv | visual review: slug,viewport,locale,theme,verdict,screenshot,note,commit,date |
| docs/report/bugs.csv, security.csv, testruns.csv | any worker |

Each worker appends to its own file only, after every batch. Rebuild the workbook with
`bash scripts/with-lock.sh report -- bash scripts/report/build.sh`.

## Efficient visual review
1. The browser run (`scripts/report/sweep.sh`, no AI needed) screenshots every tool and records its layout signature.
2. `node scripts/report/contact-sheets.mjs <variant>` puts one tool per layout plus every failed tool on contact sheets.
3. Review sheets first (Khmer, phone and complex layouts first), then individual tools as capacity allows.
4. A representative review is shown next to the other tools of its group but never marks them PASS; their Visual review
   stays PENDING until someone looked at their own screenshots.

## Fix and improve, not only report (user instruction, 2026-12-27)
- Every failure is fixed, retested in the real UI and only then marked resolved. Keep the original failing row and
  add the retest; never delete or overwrite history. Investigate every skipped, blocked and untested case.
- A passing tool is still reviewed: correct, easy to use, consistent with the shared design. Improve shared components
  first, then individual tools. Add a missing useful option or action; remove duplication and clutter; no feature bloat.
- Light and dark get equal attention (shared theme tokens only, no hardcoded colors), on desktop, tablet and mobile,
  in English and Khmer, including empty, filled, result and error states. Same for account and admin pages.
- Compare before and after screenshots for every UI change.

## Dashboard and evidence
- Admin > Verification (`/admin/verification`) reads `docs/report/status/status.json`, written by the same build as the
  workbook. Never edit status by hand; write evidence files and rebuild.
- Browser testing needs no AI: `nohup caffeinate -i node scripts/report/supervisor.mjs &` runs several workers, publishes
  `control/live.json` for the dashboard and rebuilds the report. Before a Docker rebuild create
  `control/sweep.pause`, wait until no worker is active, rebuild, then delete it. One supervisor only.
- Failures are fixed while testing continues: `node scripts/fix.mjs list | claim <ai> | done <id> "<note>"`, then after
  the rebuild `node scripts/fix.mjs retest <id>`.

## Standing approval (user instruction, 2026-12-27) and APPROVED status
- Approved without asking again: fixes, features, UI changes, shared components, translations, performance, security,
  compatible dependency updates, dev configuration, removing confirmed dead code, commit and push to `development`.
- Still ask first: production deployment, destructive database work, anything irreversible or paid, business decisions.
- APPROVED (user instruction, 2026-12-28) = functional approval: correct output against an independent answer, the sample
  runs, blank required fields and junk input are handled, field labels, help, report headings and errors have Khmer, and
  no recorded failure in those. Evidence: docs/report/functional/*.jsonl (scripts/report/fetch-definitions.sh, then
  SWEEP=1 npx vitest run functional.sweep). Visual review is recorded separately and is never marked passed unless done.
  (`reviewer` column in docs/report/visual/<worker>.csv). A new failure revokes both.

## Batches: every agent does the whole workflow
An agent owns a batch end to end: `node scripts/fix.mjs claim <ai>` (failure group) or `bash scripts/task.sh claim <ai>`,
then test, fix, improve, preview in the real UI, retest, record, and take the next one. No testing-only or fixing-only
roles. Changes to shared components need a task claim of their own first, so only one agent edits one at a time.
Another agent reviews before APPROVED. When an agent stops, release its claim with how far it got.
