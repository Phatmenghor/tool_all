# Handoff (generated 2026-12-30T00:36Z by scripts/handoff.mjs; do not edit)

## Goal
Finish and verify all 6018 tools: docs/MASTER_REQUIREMENTS.md. Decisions: docs/DECISIONS.md.

## Progress
- Fully completed: 1371 of 6018 (22.8%)
- Correctness passed: 6015. Screenshots captured: 6018. Visually reviewed: 3707, with a failure: 2314. Browser run failing: 45.
- Queue: 180 done, 0 active, 0 pending, 0 blocked or failed, 93 deferred to the owner.

## Git
- Branch development, f36af5be Guard against committing executables: ignore native binaries, add scripts/check-no-binaries.sh
- Uncommitted files: 16 (keep them; they may belong to a running worker)

## Active assignments (check the process before releasing: bash scripts/task.sh reap)
- none

## Blocked
- none

## Execution rules (permanent)
6-10 concurrent agents when resources allow; refill as workers finish; report idle capacity with its reason. Details: CLAUDE.md "Permanent execution rules"; Claude tasks to dispatch: docs/parallel/dispatch.json.

## Workers
- Supervisor: node scripts/agent-supervisor.mjs (stop: touch docs/parallel/STOP). Screenshots: node scripts/report/supervisor.mjs. Dashboard: node scripts/dashboard.mjs (http://127.0.0.1:3999).

## Next actions
Owner: review tools in Admin > Tools; check powerpoint-to-images, PowerPoint-to-PDF drawing, video/audio in a real browser; native Khmer review.
