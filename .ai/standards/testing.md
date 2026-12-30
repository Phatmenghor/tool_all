# Testing and acceptance

- A tool passes only when its output is asserted against an **independent** expected answer. Loading, HTTP 200 or a
  sample without error is not enough.
- Where applicable also: empty, invalid and boundary input, large input, repeated runs, en and km, actions (copy,
  download, reset, sample), API failure shown without a crash, output files open and match an oracle, keyboard and
  labels, no console errors, no overflow or clipping.
- Statuses: PASS, FAIL, PENDING, IN PROGRESS, BLOCKED, NOT TESTED, NOT APPLICABLE.

## Verification levels
1. **Targeted**: tests of the changed files while working (`npx vitest run <paths>`).
2. **Module**: the whole feature or tool family touched, including its API and i18n.
3. **Regression**: everything that uses what changed. A change to a global component, token, shared service or
   registry needs broad verification, not only its own tests.
4. **Full**: before "done": typecheck, lint, format, i18n, full Vitest, build. Run the full frontend suite alone, not
   next to other heavy jobs (`bash scripts/with-lock.sh`).

## Rules
- Never weaken a test or change an expected value just to pass; fix the cause.
- Results are valid only for the build (code state) they ran on; after a change, retest. Keep failing rows and add the
  retest.
- Java-dependent tests (backend suites and frontend tests that call `java`, `javac` or `keytool`) run only where Java
  is allowed: `bash scripts/verify-mac.sh` on the Mac. Never on Windows: report NOT TESTED.
- Browser and visual review only where the owner allows; otherwise record it as 'deferred to owner', never as passed.
- Commands: `docs/TESTING.md`. Report builder and evidence files: `docs/VERIFICATION.md`.
