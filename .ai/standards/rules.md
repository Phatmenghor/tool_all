# Project rules

## Safety
- **Java never runs on a Windows computer** (the Windows work PC above all): no `java`, `javac`, `mvn`,
  `scripts/test-backend.sh`, or backend image build or test run started by an AI, inside Docker included. Do not touch
  `learning-mode/backend/target`, add antivirus exclusions or rewrite tests to avoid detection. Report backend tests
  there as NOT TESTED. Enforced in part by the Maven profile `no-tests-on-windows`, `scripts/test-backend.sh`,
  `scripts/verify-mac.sh` and `vitest.no-java.mts`.
- Run `bash scripts/check-no-binaries.sh` before a push: no executables or compiled classes in git.
- The repository is **public**: never write passwords, keys, tokens, cookies, customer or personal data, private
  infrastructure details or security incident details into any file. `.env` holds local values and stays out of git.
- Tools only generate or analyse text; they never run commands. Destructive output (force push, `rm`, prune, hard
  reset) needs a warning, a preview and an explicit confirm option. Never log tokens or private keys, never default
  to disabling TLS checks, never put credentials in URLs.
- Preserve application data, local configuration and other people's uncommitted work.

## Git and approvals
- Commit verified changes to `development` and push; no force push, no production deployment.
- Approved without asking: fixes, features, UI, translations, performance, security, compatible dependency updates,
  dev configuration, removal of confirmed dead code.
- Ask first: new dependency versions or downloads, production, destructive database work, anything irreversible or
  paid, business decisions.

## Owner requirements
- Words: "category / subcategory / group" (never "catalog" in new code or text). Every tool is in one subcategory.
- Every tool: English and Khmer, two samples that run, honest limit text, bilingual docs, tests.
- Time is read only through each family's `core/clock.ts` `now()` so samples are reproducible.
- Reuse or link an existing tool; never duplicate it.
- Honesty: "not verified" where nothing was run.
- No screenshots or AI visual review unless the owner asks; visual review is then "deferred to owner", not passed.

## Shared machine
- Heavy jobs (build, full tests, migration, Docker, browser run) one at a time:
  `bash scripts/with-lock.sh <label> -- <command>`. Stop only processes you started.
- Scale the number of agents to free memory; the low-memory Windows PC has restarted with more than about two
  heavy workers. Never fall back to one worker just because one stage finished.
