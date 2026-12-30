# Current state and handoff

The only tracked memory file. Keep it short and factual: replace, do not append. The four lines below are maintained by
`bash scripts/checkpoint.sh`. History: `work/logs/HISTORY.md` (local). No secrets, account or personal details.

Updated: 2026-12-30 by claude
- **Last completed:** AI working files consolidated into `.ai/` (not yet committed)
- **Next pending:** finish and verify the current frontend and testing changes, commit, push, then run `scripts/verify-mac.sh` on the Mac
- **Running now:** several agents on testing, UI, cleanup and quality review; check before touching their files
- **Blockers:** Java tests cannot run on Windows; browser verification status to be confirmed (see below)

## State
- Product: about 6,000 browser tools. Last generated count (2026-12-30): correctness passed 6,015; "fully completed"
  (correct, captured, visually reviewed, no failure) 1,356 of 6,018. Those visual figures are from older builds.
- Design-system migration in progress (`docs/DESIGN_MIGRATION.md`); shared parts changed, per-tool screens NOT
  individually verified. Current frontend changes: not verified as a whole.
- Last backend run: 576 tests passed on the Mac (2026-12-30); not rerun since.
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
