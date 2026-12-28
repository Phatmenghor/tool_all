# Decisions (newest first; one line each, with the reason)
- 2026-12-28 Workers: Claude about 75%, Codex 25%; either takes 100% when the other is unavailable. Antigravity disabled (user).
- 2026-12-28 Headless `claude` CLI sign-in skipped by the user: Claude workers are started as in-app agents by the coordinating session.
- 2026-12-28 Light theme: the palette in MASTER_REQUIREMENTS section 5 replaces the earlier iOS palette; dark theme stays as approved.
- 2026-12-28 A tool is fully completed only with correctness PASS, captured and reviewed screenshots with no open FAIL, and no failing browser run.
- 2026-12-28 Ownership by tool family for source edits; verification batches of 50 tools are otherwise independent.
- 2026-12-28 Short-URL samples use a fixture link in the LOCAL database only.
- Sources of truth: queue docs/TASKS.tsv; evidence docs/report/ and docs/parallel/reports/; history docs/HISTORY.md;
  requirements docs/MASTER_REQUIREMENTS.md; current state docs/HANDOFF.md (generated, never edit by hand).

- docs/HISTORY.md is the session history; progress is in the generated HANDOFF.md (no separate SESSION_HISTORY or PROGRESS files).
- Java: forbidden ONLY on the Windows PC named GIT-MENGHOR. On the MacBook (Shadows-MacBook-Pro) Java, Maven and backend tests (scripts/test-backend.sh, through the shared lock) are authorized and routine; do not ask again (user, 2026-12-29). Last run 549/549 on H2 (2026-12-28).
