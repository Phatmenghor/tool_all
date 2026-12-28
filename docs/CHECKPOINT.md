# Checkpoint: read this first (keep it under 30 lines)
Updated: 2026-12-28 22:28 by claude
- **Last completed:** UI/UX pass W01-W31 (code), light palette, title scale, task queue + fallback supervisor + dashboard; tsc/lint/17862 vitest, backend 549 H2+PG, page audit (no overflow/contrast) (2026-12-28 22:28)
- **Next pending:** Browser verification of tools (A15-A24): rm docs/report/control/sweep.pause, node scripts/report/supervisor.mjs, review screenshots, fix 69 open visual FAILs in docs/report/visual/claude-v2.csv
- **Running now:** UI/UX pass: scripts/agent-worker.sh (2x codex, 1x antigravity) working docs/TASKS.tsv W01-W20; baseline audit in backups/ui-audit/baseline; light tokens + title styles applied, uncommitted. When W tasks done: review diff, tsc, lint, vitest, rebuild, node scripts/audit-pages.mjs after --touch=yes, compare dark screenshots, commit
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
