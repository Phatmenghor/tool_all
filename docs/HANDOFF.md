# Handoff (generated 2026-12-30T02:15Z by scripts/handoff.mjs; do not edit)

## Goal
Finish and verify all 6018 tools: docs/MASTER_REQUIREMENTS.md. Decisions: docs/DECISIONS.md.

## Progress
- Fully completed: 1356 of 6018 (22.5%)
- Correctness passed: 6015. Screenshots captured: 6018. Visually reviewed: 3707, with a failure: 2329. Browser run failing: 45.
- Queue: 180 done, 0 active, 0 pending, 0 blocked or failed, 93 deferred to the owner.

## Git
- Branch development, 8a4ded20 Ban backend tests on Windows (Maven profile + script) and mark them in the admin Tools listing
- Uncommitted files: 7 (keep them; they may belong to a running worker)

## Active assignments (check the process before releasing: bash scripts/task.sh reap)
- none

## Blocked
- none

## Execution rules (permanent)
6-10 concurrent agents when resources allow; refill as workers finish; report idle capacity with its reason. Details: CLAUDE.md "Permanent execution rules"; Claude tasks to dispatch: docs/parallel/dispatch.json.

## Workers
- Supervisor: node scripts/agent-supervisor.mjs (stop: touch docs/parallel/STOP). Screenshots: node scripts/report/supervisor.mjs. Dashboard: node scripts/dashboard.mjs (http://127.0.0.1:3999).

## Next actions
Claim the next pending task: bash scripts/task.sh list
