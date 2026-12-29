# Session handoff (2026-12-29, written for the next account or session)

Read in this order: CLAUDE.md, docs/HANDOFF.md, docs/DECISIONS.md, this file, docs/CHECKPOINT.md, then `bash scripts/resume.sh`.
No secrets are stored here.

## Standing rules (all still apply)
- Branch `development`; commit and push verified changes only; never `git add -A`; never touch production.
- Java/Maven/backend tests are allowed on the MacBook (hostname Shadows-MacBook-Pro), forbidden only on the Windows PC GIT-MENGHOR.
- NO browsers (Playwright/Chrome), NO screenshots, NO AI visual review (user, 2026-12-29). Browser-dependent checks are
  DEFERRED TO OWNER and never counted as passed. Do not kill the user's own browsers.
- Keep many workers running (up to 10: Claude 7, Codex profiles 1-3 one each, CODEX_HOME=$HOME/.codex-account-N). Scale by
  CPU/RAM/swap. Codex 3 shares the Team workspace limit and is paused until its reset (about 05:29 UTC); never circumvent.
- Heavy jobs only through `bash scripts/with-lock.sh <label> -- <cmd>`. Never delete a live lock.
- A tool is PASS only when output is asserted against an independent oracle (docs/DECISIONS.md "Acceptance standard").

## State at handoff
- Last pushed commit: see `git log -1` (40484545 or later). Full chain was green at 199b8723: tsc, eslint, vitest 19032 passed,
  0 failed. Containers were rebuilt from 199b8723 and healthy. Backend H2 549/549 and PostgreSQL 16.16 549/549 passed earlier
  (V91, V92 applied); R03 reruns them on current code.
- Correctness (latest verdict per tool, header-aware, `node scripts/report/engineering-metrics.mjs`): PASS 5864 (97.4%),
  NOT TESTED 132, PARTIAL 15, BLOCKED 4, PENDING 3, FAIL 0 at 11:05; F080/F082 were still adding rows. 86+68 tools are
  covered by batches F080 (done) and F082 (running).
- Khmer: T01-T27 done; T11, T14, T15, T24 are partial (tails remain; R04 is working on them). Browser-only verification of the
  Khmer output is deferred to the owner.
- Dashboard: http://127.0.0.1:3999 (scripts/dashboard.mjs, pid recorded in docs/parallel/supervisor.json era; restart with
  `nohup node scripts/dashboard.mjs`). Supervisor: `nohup node scripts/agent-supervisor.mjs` (reads Codex profiles through
  `codex app-server`; headless `claude` is not signed in, so Claude workers are started from the lead session).

## Task ownership at handoff (docs/TASKS.tsv is authoritative)
Running when written: R01a, R01b, R01c (robustness harness, files src/tools/client/__tests__/robustness-*.ts), R03 (backend H2 +
PostgreSQL), R04 (Khmer bulk audit), R05 (shared UI source review) owned by claude in-app subagents; F082 (codex1) and F083
(codex2) owned by supervisor Codex workers. In-app Claude workers write no heartbeat: if a new session finds these tasks
`active` with no live process, `bash scripts/task.sh release <id> "<note>"` and continue from their reports in
docs/parallel/reports/ and their changed files.
Pending/blocked: A14 (final non-browser part: backend runs = R03), A21; F010/W38/A09/A17-A20/A22/A24/R02 are DEFERRED TO OWNER.
24 NOT TESTED file tools were resolved by cFile: 36 of 37 PASS in real Chrome earlier; `free-api` NOT TESTED (service 8082 down).

## Uncommitted work in the tree (preserved, NOT verified, do not blindly commit)
- From the stopped browser worker cF010: styles/globals.css (light muted-text contrast), jwt/tools/integration.ts (+test)
  (Nimbus HashSet audiences), url/tools/learn-c.ts (+test) (punycode example), __tests__/f010-browser.test.ts. R05 reviews them.
- New harness and audit files: robustness-a/b/c tests and harness, khmer-audit test, verify-actions-ui.mjs (browser script, do
  not run), f080/f082 test files from Codex, docs/parallel/fixtures/.
- Review with `git status`, run the family tests through the lock, then commit family by family.

## Remaining engineering scope, in order
1. Collect R01a/b/c, R03, R04, R05, F082, F083 results; fix reproducible defects; commit family by family.
2. Full chain through the lock: tsc, eslint, `npx vitest run`, `next build`; rerun backend H2/PostgreSQL if backend changed.
3. Rebuild with `bash scripts/deploy/up.sh tools` (under the lock) and check both containers healthy (no browser).
4. Regenerate docs/report/engineering-metrics.json and the final Excel (docs/report/ShadowTools_Full_Project_Verification_Report.xlsx
   via scripts/report/build_report.py), list DEFERRED TO OWNER items and limitations for the user.
Do not claim 100% while any required non-browser check is unverified; report browser items as owner-deferred.
