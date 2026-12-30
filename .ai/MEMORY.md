# Current state and handoff

The only tracked memory file. Keep it short and factual: replace, do not append. The four lines below are maintained by
`bash scripts/checkpoint.sh`. History: `work/logs/HISTORY.md` (local). No secrets, account or personal details.

Updated: 2026-12-30 20:36 by claude
- **Last completed:** Mac verification of the rename and admin cleanup: backend 552/552 on H2 and PostgreSQL, frontend 25285 tests, build, docker healthy (2026-12-30 20:36)
- **Next pending:** Owner: browser review of admin pages; confirm removed admin features; rotate committed credentials
- **Running now:** several agents on testing, UI, cleanup and quality review; check before touching their files
- **Blockers:** Java tests cannot run on Windows; browser verification status to be confirmed (see below)

## State
- Product: about 6,000 browser tools. Last generated count (2026-12-30): correctness passed 6,015; "fully completed"
  (correct, captured, visually reviewed, no failure) 1,356 of 6,018. Those visual figures are from older builds.
- Design-system migration in progress (`docs/DESIGN_MIGRATION.md`); shared parts changed, per-tool screens NOT
  individually verified. Frontend on the final code: typecheck, lint (0 errors), prettier, i18n, option specs, 25285 tests (0 failed, 44 skipped)
  and `next build` pass. Per-tool screens and the admin pages are NOT browser-checked.
- Backend, Mac, 2026-12-30 on the final code: 552 of 552 tests pass on H2 and on PostgreSQL 16 (throwaway DB, dropped after);
  Flyway reaches V95 with 0 failed (V94 usage client IP, V95 rename of stored site-name text). free-api, movie backend and
  resource-storage tests pass. Docker images build; backend and frontend start healthy and answer.
- Testing infrastructure being added: `docker/frontend-test.Dockerfile`, `scripts/test-frontend.sh`,
  `scripts/verify-mac.sh`.

## Decisions still in force
- Visual review is the owner's unless asked otherwise; never counted as passed.
- Earlier instruction (2026-12-29): no browser or screenshot runs. A later request asks for browser and responsive
  verification; confirm the scope before launching browsers.
- Engineering completion, manual testing and overall verification are reported separately (admin Tools listing).
- Light palette and radii in older requirement text are replaced by the tokens in `globals.css`.
- A verification result is valid only for the build it was run on.

## Known limits
- Never run against real Docker, cron daemons, systemd, Kubernetes, GitHub or GitLab targets for the generated output
  of those tool families; some generated code is not compiled; Khmer wording not reviewed by a native speaker.
- `scripts/resume.sh`, `job.sh` and `with-lock.sh` use macOS paths and commands; on Windows treat their output with care.
