# TM3: test evidence export and runner

RESULT: done

Files: scripts/report/export-test-evidence.mjs, run-tool-tests.mjs, test-evidence.test.mjs (6 node tests; 10 pass with
the metrics tests). Output: docs/report/control/test-evidence.json (test-runs.json keeps runner results across exports).

Counts (6018 tools): PASSED 5960, PARTIAL 15, BLOCKED 4, NOT_TESTED 39, FAILED 0.
PASSED is what the verdict reports record with an oracle, not a fresh re-run; engineering-metrics shows 5979 PASS, the
difference is browser-run-only evidence, which is not counted. Unknown-tool and manual results are never produced.

Runner smoke test (real vitest through the lock): age-calculator and json-viewer PASSED on assertions naming the slug.

For TM1 / lead:
- note is at most 500 characters; testedAt and gitCommit are null for NOT_TESTED rows that have no run.
- testedAt/gitCommit come from the last commit of the verdict report (file time if uncommitted), kept while unchanged.
- ui fingerprint is shared by all tools (workspace, components custom/shared/tools/ui, globals.css, tailwind config);
  khmer is per category (the global kh.json is excluded so admin labels do not invalidate tools); logic is per source set.
  Re-run the export after TM2 and other source edits settle, before the first import.
- The runner is not scheduled: someone runs `node scripts/report/run-tool-tests.mjs` after queueing in the admin page.
