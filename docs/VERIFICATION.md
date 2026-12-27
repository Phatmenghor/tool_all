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
