# SQL Tools verification

Written 2026-12-24. Except for "Playground worker and time limit", nothing was executed while writing this file. "Observed" means the lead saw the result earlier that day on Windows. "Read in code" and "from older notes" items were not re-verified.

## Fixtures and coverage (read in code, not re-verified)

- `docs/sql-tools-manifest.json` lists 253 tools in 13 groups. The manifest entry `csv-to-sql` is served by the existing slug `csv-to-sql-inserts`.
- `V61__sql_tools.sql` seeds the family.
- `SqlSeedApiTest` checks all 253 tools (using `existingSlug` where given) for presence in the client manifest, `CLIENT_SIDE`, `READY`, EN and KH translations and placement under SQL Tools, and checks the 13 groups.
- Engine tests are in `shadowtools/frontend/src/tools/client/sql/__tests__/` (6 files): core, conversions and dialects, extended engines, injection, performance, security and playgrounds, and documentation.
- Playgrounds use `sql.js` (SQLite) and PGlite (PostgreSQL) in memory.

## Confirmed results (observed earlier on 2026-12-24, Windows)

| Gate | Result |
| --- | --- |
| Backend `mvn test` | 449 tests, 0 failures, including `SqlSeedApiTest`. |
| Full frontend Vitest | 5,535 passed, 8 failed, 8 skipped. This is the whole repository, not SQL Tools alone. |
| Full Vitest after the fixes | Not rerun. |

The recorded failure causes were Python detection (API and JWT tests), duplicate `json-schema` slugs between `json-tools` and `api-tools`, the crypto engine list, a load timeout and a missing Windows `canvas` package. None of them is recorded as a SQL failure.

## Playground worker and time limit (run on 2026-12-24, Windows, Node)

- The guards and statement splitting run on the page; the database runs in `sql/playground/playground.worker.ts`. The worker is terminated after success, error, timeout (10 s for the user's statements, 60 s to load the engine) or cancel. Cancel, a new run, switching tools and leaving the page abort the run.
- Where `Worker` does not exist (Vitest/jsdom), `sql/playground/engine.ts` runs in-process with **no time limit**.
- `playground-runner.test.ts` (7 tests) covers the limits and cancel with a fake worker and fake timers, and terminates an endless recursive `sql.js` query running in a Node worker thread.
- Vitest over `src/tools/client/sql` and `src/workspace`: 19 files, 493 tests passed. This includes the documentation test that compares live SQL tool output with the recorded examples.
- ESLint and Prettier passed on the changed frontend files. `tsc --noEmit` reported no errors under `src/`; it did report errors in the generated `.next/dev/types/validator.ts`, which refers to removed `catalogs` routes.

## Not verified

- The playground worker in a real browser: that the bundler emits `playground.worker.ts`, that `sql.js` and PGlite load inside it, that a PGlite query is interrupted by termination, and the Cancel button. No `next build` or browser run was done.

- Browser checks (`scripts/verify-sql-ui.mjs`): not run. This includes loading the WASM playgrounds in a real browser.
- Docker and PostgreSQL: `V61` was not applied to a real PostgreSQL, and no generated or converted SQL was run against PostgreSQL, MySQL, MariaDB, Oracle or SQL Server servers. The test configuration defaults to H2 in PostgreSQL mode (read in code).
- Generated model code: PHP and Go are not installed on the Windows machine. No compile result for the other languages is recorded.
- Whole-repository ESLint, Prettier and Vitest results for the current tree are not recorded here.

## Gaps and mismatches noticed

- **Playground memory limit.** The brief asks for memory limits. A browser Web Worker cannot be given a memory cap, and none is emulated. The row cap (500) trims a result after the statement has produced it.
- **Missing engine verification script.** The brief asks for `scripts/verify-sql-tools.sh` and `.mjs` to run SQL against real engines. Neither file was found. Only `verify-sql-ui.mjs`, `capture-sql-outputs.mjs`, `export-sql-specs.mjs` and `load-sql-ts.mjs` exist for SQL.
- `docs/AGY_PROGRESS.md` (the SQL progress notes) is stale: all ten implementation steps are still unchecked and it records no test counts.
