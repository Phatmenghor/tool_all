# Checkpoint: read this first (keep it under 30 lines)
Updated: 2026-12-27 21:12 by claude
- **Last completed:** wave 2 integrated: full tests, rebuild, browser checks; committing and pushing to development (2026-12-27 21:12)
- **Next pending:** 1) review Codex design diff (docs/review/codex_design_report.md), tsc/eslint/vitest, rebuild (V79 + header 320px) 2) after ui-sweep: triage failures 3) remaining DB findings 4,7-21 4) duplicate tools BUG-01..03
- **Running now:** wave 2: W1-W4 Claude subagents, C1 C2 codex, A1 agy (docs/parallel/BOARD.md); then integrate, full tests, rebuild, commit, push
- **Blockers:** codex-db-fix (T08) stopped mid-task: Codex sign-in could not be refreshed (logged out / other account). Files changed are kept; Claude lead finishes and verifies. Other workers unaffected.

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
