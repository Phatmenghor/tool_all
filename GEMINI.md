# Project instructions

Start every session (Claude Desktop, Claude Code CLI, Codex CLI, Antigravity) with:

1. `bash scripts/resume.sh`: jobs, locks, containers, images, migrations, checks already passed, accounts.
2. `docs/CHECKPOINT.md`: last completed task and next pending task (short).
3. `docs/PROJECT_MEMORY.md`: rules, map of the repo, status.

After every finished task run `bash scripts/checkpoint.sh done|next|running|verified ...` so a swapped account or a
restarted session continues in under a minute without repeating finished work. Do not commit or push unless the user asks.
