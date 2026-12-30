# Testing and acceptance

- A tool passes only when its output is asserted against an **independent** expected answer. Loading, HTTP 200 or a
  sample without error is not enough.
- Where applicable also: empty, invalid and boundary input, large input, repeated runs, en and km, actions (copy,
  download, reset, sample), API failure shown without a crash, output files open and match an oracle, keyboard and
  labels, no console errors, no overflow or clipping.
- Statuses: PASS, FAIL, PENDING, IN PROGRESS, BLOCKED, NOT TESTED, NOT APPLICABLE.
- Evidence is valid only for the code it was run on. Keep failing rows and add the retest.
- While working run the tests of changed files; before "done": typecheck, lint, format, i18n, full Vitest.
- Java-dependent tests (backend suites and frontend tests that call `java`, `javac` or `keytool`) run only where Java
  is allowed: `bash scripts/verify-mac.sh`.
- Commands: `docs/TESTING.md`. Report builder and evidence files: `docs/VERIFICATION.md`.
