# Handoff (generated 2026-12-29T04:03Z by scripts/handoff.mjs; do not edit)

## Goal
Finish and verify all 6018 tools: docs/MASTER_REQUIREMENTS.md. Decisions: docs/DECISIONS.md.

## Progress
- Fully completed: 1371 of 6018 (22.8%)
- Correctness passed: 6013. Screenshots captured: 6018. Visually reviewed: 3707, with a failure: 2314. Browser run failing: 45.
- Queue: 90 done, 2 active, 0 pending, 0 blocked or failed.

## Git
- Branch development, 40484545 Execution strategy: no browsers, maximum speed; defer browser tasks to owner; add R01-R05, F083
- Uncommitted files: 41 (keep them; they may belong to a running worker)

## Active assignments (check the process before releasing: bash scripts/task.sh reap)
- F082 codex1 since 2026-12-29 11:01
- F083 codex2 since 2026-12-29 11:01

## Blocked
- none

## Workers
- Supervisor: node scripts/agent-supervisor.mjs (stop: touch docs/parallel/STOP). Screenshots: node scripts/report/supervisor.mjs. Dashboard: node scripts/dashboard.mjs (http://127.0.0.1:3999).

## Next actions
1. Check what is still running: `pgrep -fl "agent-supervisor|agent-worker|codex exec"`. Codex workers run outside any Claude session; do not start duplicates.
2. Claude tasks still marked active (F007, F008 and any other `claude` owner) belonged to the previous account's in-app agents: if no agent of yours holds them, `bash scripts/task.sh release <id> "account switch"`.
3. Verify the uncommitted source fixes (docs/parallel/reports/visual-fix-2.md, W34-W39): tsc, eslint, vitest (and backend tests for migrations V91/V92), then commit and push to development. Stop or wait for Codex workers editing the same files first.
4. Rebuild (`bash scripts/deploy/up.sh tools`), then recapture the slugs listed in visual-fix-2.md, W34, W35. The screenshot sweep is PAUSED: remove docs/report/control/sweep.pause to resume.
5. Still open: Khmer prose from report engines (most V001-V011 fails), nginx report in Khmer, offline banner in some captures, visual review of the remaining batches (queue V*), then final Excel report and push.
6. Keep claiming with `bash scripts/task.sh next claude V` / `F` until no task is pending.

Note 23:39: Claude worker B finished F001/F003/F005/F007 (195 PASS, 0 FAIL, 5 NOT TESTED; 8 engine fixes uncommitted, see F00*.md). Also open: cron docs.test.ts fails on scheduled-log-rotation-generator (stale captured example); a temporary zz-f008-dump.test.ts failed to load (delete if F008 has finished).
