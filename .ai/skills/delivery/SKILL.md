---
name: delivery
description: Build, run, document, record memory, prepare releases and operate the shared task queue; git operations belong to the integration owner.
---

## Purpose
Integrate verified work, keep the repository clean and documented, and run the shared queue safely.

## When to use
Starting or finishing any task, rebuilding local apps, updating docs or memory, preparing a commit or release.

## Required context
`.ai/WORKFLOW.md`, `.ai/MEMORY.md`, `standards/rules.md`, `docs/DEPLOYMENT.md`.

## Process
1. Queue (`bash scripts/ai <command>`, `--as <worker-id>` or `AI_WORKER`; Node, same on macOS and Windows): `status`, `tasks [--status --role --worker --feature --module]`, `plan "<request>"`, `task add "<title>" --cap X --owns p1,p2 --deps ID --accept "..." --gates review,test`.
2. Work: `task claim next` (fails with OWNERSHIP while another task holds the files); `task heartbeat <id>` and `task checkpoint <id> "<done>"` after each step; never edit a file another running task owns.
3. Finish: `task submit <id> --evidence "<command and result>"`; gates (review, test) are done by a different worker with `task submit <gate-id> --result pass|fail --note "..." --evidence "..."`. Problems: `task fail`, `task block`, `task release`; later `resume`, `verify`, `report`. States: PENDING READY ASSIGNED RUNNING REVIEW TESTING NEEDS_FIX BLOCKED PAUSED VERIFIED COMPLETED.
4. Heavy jobs (build, full tests, migrations, Docker) one at a time: `bash scripts/with-lock.sh <label> -- <command>`; scale workers to free memory; stop only processes you started.
5. Local apps: back up with `bash scripts/db/backup.sh`, keep volumes and `.env`; `bash scripts/deploy/up.sh services|tools|free-api|movie|all`; new machine `bash scripts/setup.sh`; HTTPS-inspecting network `scripts/export-extra-ca.ps1`. No backend image build on Windows. Never production, never delete volumes, data or others' local configuration.
6. Documentation: only real, run or code-checked behaviour and honest limits, one source per fact, English and Khmer tool docs; no secrets or private details (public repo). Update `MEMORY.md` for decisions another session needs.
7. Git: only the integration owner commits and pushes verified changes to `development`; no force push; run `bash scripts/check-no-binaries.sh` first.

## Verification
`git status`, `git diff --stat`, check-no-binaries, evidence recorded for every task; unrun items listed as NOT TESTED, browser items as deferred to the owner.

## Completion
Report commands run, services started (and left running), what was verified and what was not, and the commit hash after push.
