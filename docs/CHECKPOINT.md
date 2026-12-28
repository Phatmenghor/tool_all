# Checkpoint: read this first (keep it under 30 lines)
Updated: 2026-12-28 01:58 by claude
- **Last completed:** A01: wave-3 tests green (13531 pass, 3 skip, tsc clean), K1/K2 CSVs corrected, not committed (2026-12-27 22:53)
- **Next pending:** supervisor running. Open: short-url sample tools LINK_NOT_FOUND (need a seeded short link), 26 BLOCKED by rate limit (requeue), then bash scripts/task.sh list: A03 A05 A06 A07 correctness, A16 visual review, A19 admin pages, A24 sample files, A26 offline samples
- **Running now:** full browser sweep: nohup bash scripts/report/sweep.sh, log /private/tmp/claude-501/jobs/sweep.log; pause with touch docs/report/sweep.pause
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
