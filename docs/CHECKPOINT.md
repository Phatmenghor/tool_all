# Checkpoint: read this first (keep it under 30 lines)
Updated: 2026-12-28 09:55 by claude
- **Last completed:** A16 visual review of desktop-en-light + 2 phone variants; shared UI fixes uncommitted, retest list docs/report/control/queue-after-rebuild.txt needs a frontend rebuild first (2026-12-28 09:41)
- **Next pending:** New computer: copy .env, start the stack (bash scripts/deploy/up.sh tools), set TOOLS_PLAYWRIGHT_CORE, copy docs/report/control/queue-after-rebuild.txt is local-only, then node scripts/report/supervisor.mjs; remaining: A07 117 rows, 5 BLOCKED, sql-test-case-generator FAIL, visual FAILs, A16 other variants, A19 A24 A26, then full regression
- **Running now:** codex A07, agy A05, claude subagent A06 writing known-answer tests; then run agy tests, integrate, commit. Visual review: sheet 3+ of desktop-en-light; short-url sample LINK_NOT_FOUND still open
- **Blockers:** Codex workspace out of credits (all K workers stopped 2026-12-27 21:44). Antigravity headless cannot run commands, so it can only write files unattended.

## Resume in 3 steps
1. `bash scripts/resume.sh`: shows jobs, locks, containers, images, migrations, checks already passed, AI accounts.
2. Do "Next pending". Reuse healthy containers and images; rebuild only when resume.sh says the image is older than the source.
3. After each finished task: `bash scripts/checkpoint.sh done "..."`, `next "..."`, and `verified <name> "<result>"` for every passed check.

## Permanent rules
- This file stays short. Detail goes to `docs/HISTORY.md` (append-only log) and `docs/PROJECT_MEMORY.md` (rules, map, status).
- Incremental checks while working: run only the tests for the files you changed. Full regression (tsc, eslint, prettier, i18n:check, whole vitest twice, backend tests, browser matrix) before calling a family finished.
- A `verified` entry is valid only while the code is unchanged; resume.sh marks it stale otherwise. Never skip a stale check.
- Never clear a lock or kill a process unless resume.sh (or you) confirmed no job is running. Stop only what you started.
- Do not commit or push unless the user asks (`bash git-push.sh` is the user's command).

## Next (2026-12-28)
Continue on the MacBook from docs/HANDOVER_2026-12-28.md.
