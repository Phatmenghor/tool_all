# Checkpoint: read this first (keep it under 30 lines)
Updated: 2026-12-29 11:03 by claude
- **Last completed:** account handoff prepared; SESSION_HANDOFF.md written (2026-12-29 11:03)
- **Next pending:** collect running worker reports, review uncommitted WIP, full chain, rebuild, final Excel (docs/parallel/SESSION_HANDOFF.md)
- **Running now:** R01a/b/c, R03, R04, R05 (claude in-app); F082 codex1, F083 codex2 (supervisor); see docs/parallel/SESSION_HANDOFF.md
- **Blockers:** Codex 3 credits depleted until about 05:29Z; headless claude not signed in; free-api service 8082 down; browser checks DEFERRED TO OWNER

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
