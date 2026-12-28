# Checkpoint: read this first (keep it under 30 lines)
Updated: 2026-12-28 23:22 by claude
- **Last completed:** Cross-session memory: docs/HANDOFF.md (auto every 5 min), MASTER_REQUIREMENTS.md, DECISIONS.md; W38/W39 queued (2026-12-28 23:22)
- **Next pending:** Verification queues: docs/TASKS.tsv F*/V* batches (BRIEF_VERIFY.md), Claude in-app agents + supervisor (codex only, out of credits; antigravity disabled). After batches: run tsc/lint/vitest, commit, rebuild, recapture fixed slugs (docs/parallel/reports/visual-fix-2.md, W34, W35)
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
