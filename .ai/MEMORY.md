# Current state and handoff

The only tracked memory file. Keep it short and factual: replace, do not append. The four labelled lines below are
maintained by `bash scripts/checkpoint.sh`. No secrets, account or personal details. Older detail is in `git log`.

Updated: 2026-12-30 21:25 by claude
- **Last completed:** Dynamic multi-AI workflow: 5 groups, 7 stages, 4 modes, SQLite queue, provider priority, ai CLI, design registry (2026-12-30 21:25)
- **Next pending:** Owner: browser review of admin pages; confirm removed admin features; rotate committed credentials
- **Running now:** several agents on testing, UI, cleanup and quality review; check before touching their files
- **Blockers:** Java tests cannot run on Windows; browser verification status to be confirmed (see below)

## Start of every session
1. Read `.ai/PROJECT.md`, `.ai/WORKFLOW.md`, this file.
2. `bash scripts/ai status`, then `git status` and `git log -5`.
3. Continue from the last verified state below; check other agents' files before touching them.
4. Branch `development`; commit verified work and push; no production deploy.
5. A verification result is valid only for the build it ran on.

## State (branch `development`)
- Product: about 6,000 browser tools. Last generated count (2026-12-30): correctness passed 6,015; "fully completed"
  (correct, captured, visually reviewed, no failure) 1,356 of 6,018. Visual figures are from older builds.
- App folder renamed `shadowtools/` to `learning-mode/` (553ae05d). Java packages, database names and media project
  name unchanged. Visible name "Learning Mode" (`SITE_NAME`). Ignored local files may remain under an old `shadowtools/`.
- Design-system migration in progress (`docs/DESIGN_MIGRATION.md`); per-tool screens and admin pages NOT browser-checked.
- Testing infrastructure: `docker/frontend-test.Dockerfile`, `scripts/test-frontend.sh`, `scripts/verify-mac.sh`.
- Resume helpers: `bash scripts/resume.sh`, `scripts/with-lock.sh` (heavy jobs one at a time), `scripts/checkpoint.sh`.

## Latest verified (Mac, 2026-12-30, fc76d90d)
- Backend: 552/552 on H2 and PostgreSQL 16 (throwaway DB); Flyway reaches V95, 0 failed (V94 usage client IP, V95
  stored site-name text). free-api, movie backend and resource-storage tests pass.
- Frontend: typecheck, lint (0 errors), prettier, i18n, option specs, vitest 25285 passed, 0 failed, 44 skipped; `next build`.
- Docker: `docker compose build` ok; backend and frontend healthy; page title "Learning Mode".
- Found and fixed by that run: Prettier (436 files), CodeMirror packages (`npm ci`), rename fallout in goldens/docs,
  O(n^2) `parseJson` repeated-key scan (1 MB repair took 17 s), unused mail settings, slow-test timeouts (assertions unchanged).

## Decisions in force
- AI workflow (2026-12-30): five logical groups (coordinator, designer, developer, qa, delivery), seven stages, automatic modes
  QUICK/STANDARD/ADVANCED/FULL, one SQLite queue (`bash scripts/ai`, see WORKFLOW.md). Provider priority Codex, Antigravity,
  Claude Code; limited providers get no retries and no account rotation. Active agents include the coordinator: 4 default, 5 max.
  Failover and recovery are verified with simulated workers only (53 tests); Codex and Antigravity load AGENTS.md/GEMINI.md
  (checked with real runs); Stitch and Figma are NOT connected (`ai design status`).
- Visual review is the owner's unless asked otherwise; never counted as passed.
- Earlier instruction (2026-12-29): no browser or screenshot runs. A later request asks for browser and responsive
  verification; confirm scope before launching browsers. Never kill the user's own browsers.
- Engineering completion, manual testing and overall verification are reported separately (admin Tools listing).
- A tool is PASS only when output is asserted against an independent oracle. Light palette in older text is replaced by
  tokens in `globals.css`.
- Never claim an unexecuted or partly tested item as passed; never change an expected value just to pass.

## Owner decisions pending
- Browser review of admin pages, popups, Subcategories, usage logs, EN/KH, light/dark, mobile.
- Confirm removal: admin Tool category bulk actions, CSV/Excel export, evidence import, review panel (a failed test
  cannot be resolved there); Subcategories cannot move to another parent; the admin "create tool" endpoint (tools come
  from migrations).
- Rotate credentials that were once committed (admin password first); replace the default admin e-mail and seed
  password in `application-*.yaml` and `.env.example` with required environment variables.
- Native-speaker review of Khmer wording.

## Known limits
- Java, Maven and backend tests: forbidden on the Windows work PC (antivirus incident; report NOT TESTED), allowed on the
  MacBook, ask elsewhere. Commits 8a4ded20 (ban, Maven profile) and 2cc9c81f (Docker builds skip test compilation).
- `.vscode/settings.json` turns Java auto-build off; re-enable on the Mac locally, do not push that to the PC.
- Generated output of Docker, cron, systemd, Kubernetes, GitHub and GitLab tool families never run against real targets;
  some generated code is not compiled.
- `scripts/resume.sh`, `job.sh`, `with-lock.sh` use macOS paths; on Windows treat their output with care.
- Platform steps for pulling on the Mac: `.ai/CONTINUE_ON_MAC.md`.
