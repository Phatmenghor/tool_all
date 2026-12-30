# Decisions (newest first; one line each, with the reason)
- 2026-12-28 Workers: Claude about 75%, Codex 25%; either takes 100% when the other is unavailable. Antigravity disabled (user).
- 2026-12-28 Headless `claude` CLI sign-in skipped by the user: Claude workers are started as in-app agents by the coordinating session.
- 2026-12-28 Light theme: the palette in MASTER_REQUIREMENTS section 5 replaces the earlier iOS palette; dark theme stays as approved.
- 2026-12-28 A tool is fully completed only with correctness PASS, captured and reviewed screenshots with no open FAIL, and no failing browser run.
- 2026-12-28 Ownership by tool family for source edits; verification batches of 50 tools are otherwise independent.
- 2026-12-28 Short-URL samples use a fixture link in the LOCAL database only.
- Sources of truth: queue docs/TASKS.tsv; evidence docs/report/ and docs/parallel/reports/; history docs/HISTORY.md;
  requirements docs/MASTER_REQUIREMENTS.md; current state docs/HANDOFF.md (generated, never edit by hand).

- docs/HISTORY.md is the session history; progress is in the generated HANDOFF.md (no separate SESSION_HISTORY or PROGRESS files).
- Java: forbidden ONLY on the Windows PC named GIT-MENGHOR. On the MacBook (Shadows-MacBook-Pro) Java, Maven and backend tests (scripts/test-backend.sh, through the shared lock) are authorized and routine; do not ask again (user, 2026-12-29). Last run 549/549 on H2 (2026-12-28).
- Worker lifecycle (2026-12-29): a visual-review worker runs out of context after ~100 images, so one batch (or 25 tools) per fresh worker is the normal lifecycle. In-app Claude agents cannot restart themselves: the lead session dispatches a new worker after each hand-back (assignments of 10-25 tools; contact sheets first). Batches reviewed only partially (result images only) are never marked fully verified: follow-up tasks VI01 (initial images), VT01 (tablet), VK01 (desktop Khmer dark). scripts/with-lock.sh gives backend-test, build, rebuild and deploy labels priority over ordinary jobs.
- File ownership while fixing (2026-12-29): cron engine correctness files and cron/core/c-*.ts belong to cCron, Khmer strings in cron tools and i18n messages to cI18n, workspace and shared components to cFix. A worker needing another's file messages the lead.

## Evidence validity and blocked V tasks (2026-12-29)
- A visual or correctness result is valid only for the build recorded with it. Reviews captured on build 4e81ca5e4ab7 or
  earlier (all V012-V057 Codex reviews and every Claude review of 2026-12-29 before 09:01) are HISTORICAL: kept in
  docs/report/visual and docs/parallel/reports, never counted as current approval. Current build after the 09:01 rebuild
  is in docs/report/control/live.json ("build"). Tools whose shared files changed since their evidence build are
  re-captured by the sweep (queue.txt) and re-reviewed; unaffected tools keep their evidence only if the capture build
  still matches the tool's source files.
- V tasks marked blocked by Codex are completed reviews that found FAIL rows (not provider failures). They stay blocked
  until the failing rows are fixed and re-reviewed on a current build; fix work goes to owner-scoped Claude workers.
- Supervisor: scripts/agent-supervisor.mjs is alive (state refreshed every 20 s). It can only start Codex workers
  (headless `claude` is not signed in; that needs `claude auth login` by the user). Claude workers are in-app agents
  dispatched by the lead session. Abandoned tasks are released by `task.sh reap` (tested 2026-12-29: dead worker pid with
  an old heartbeat released V023). In-app agents write no heartbeat, so the lead releases their tasks by hand.

## Priority change: no screenshots, fix first (user, 2026-12-29)
- STOP all screenshot capture and AI visual review (sweep supervisor stopped, `sweep.pause` set, no new queue). Do not
  restart them unless the user asks again. All existing screenshots and evidence stay untouched.
- Visual review is DEFERRED TO OWNER: the user reviews the site personally. Deferred reviews are never counted as passed
  and are not part of the engineering completion percentage.
- Engineering work now: fix every FAIL finding from the V reports (read the CSV/notes, fix by cause, no screenshots),
  functional correctness with independent oracles (automated, headless tests; browser functional tests only without
  saving screenshots), English and Khmer completion, UI/UX via code and automated layout checks, backend and PostgreSQL
  application tests, builds. Target 6 Claude + 1 Codex (Codex currently out of credits).
- Progress is reported as separate numbers: implementation, functional correctness, automated testing, translation,
  known defects, owner visual review (DEFERRED).
- End state: rebuild frontend and backend, check health, leave the latest app running for the owner, final Excel report,
  list of limitations and manual review items.

## Acceptance standard for every tool (user, 2026-12-29)
A tool is complete only when its output is asserted against an independent expected result AND it passes, where applicable:
functional and correctness checks, validation (empty, invalid, boundary), large inputs, repeated execution (same result
every run, no state leaking), localization (en and km), responsive layout checks without screenshots (no horizontal
overflow, no clipping, via computed geometry), accessibility (labels, roles, focus order, contrast by computed styles),
regression tests, browser console errors (none), API failures (error shown, no crash) and file integrity (output file
opens and matches an oracle). Opening or running without error is never a PASS. Visual appearance stays DEFERRED TO OWNER.
Existing valid evidence is kept and not retested unless its build or a shared dependency changed. Run independent checks
in parallel.
- 2026-12-29 New scope: test management in the Admin Tools listing (docs/parallel/BRIEF_TESTING.md). Manual review is the owner's; engineering completion, manual completion and overall verification are reported separately.

## Windows ban enforced in code (user, 2026-12-30)
Maven profile no-tests-on-windows skips compiling and running tests on Windows (verified: 414 main classes, 0 test classes with the profile on; 96 test classes and 576 passing tests on the Mac). test-backend.sh refuses on Windows. Admin Tools listing shows a Windows notice and a "Not tested on Windows" remark for non-client tools whose automated status is not PASSED. Antivirus flagged only compiled .class/.jar and java.exe running them; the repo tracks none (scripts/check-no-binaries.sh).
