# UUID & ID Generators verification

Written 2026-12-24. Nothing was executed while writing this file. "Observed" means the lead saw the result earlier that day on Windows. "Read in code" and "from older notes" items were not re-verified.

## Fixtures and coverage (read in code, not re-verified)

- `docs/uuid-tools-manifest.json` lists 280 tools in 12 groups, plus two reused tools: `sql-uuid-generator` and `password-generator`.
- `V65__uuid_id_generators.sql` seeds the family. `V67__remove_other_dev_tools.sql` moves `uuid-generator` into it.
- `UuidSeedApiTest` checks each manifest tool's name, order, group, `CLIENT_SIDE`, `READY`, engine code and reviewed EN and KH translations. It also checks the 12 groups, `uuid-generator`, the two links and a total of 283 tools on the category page.
- Engine tests are in `shadowtools/frontend/src/tools/client/uuid/__tests__/` (14 files). `uuid-core.test.ts` uses RFC 9562 vectors. `database-tools.test.ts` runs SQLite statements when `node:sqlite` is available.

## Confirmed results (observed earlier on 2026-12-24, Windows)

| Gate | Result |
| --- | --- |
| Backend `mvn test` | 449 tests, 0 failures, including `UuidSeedApiTest`. |
| Full frontend Vitest | 5,535 passed, 8 failed, 8 skipped. This is the whole repository, not UUID tools alone. |
| Full Vitest after the fixes | Not rerun. |

The recorded failure causes were Python detection (API and JWT tests), duplicate `json-schema` slugs between `json-tools` and `api-tools`, the crypto engine list, a load timeout and a missing Windows `canvas` package. None of them is recorded as a UUID failure.

## Older results (from `docs/AGY_PROGRESS_UUID.md`, not re-verified)

- 377 unit tests passing across 14 test files.
- 560 documentation outputs captured and verified.
- i18n tests passing.

## Not verified

- Browser checks (`scripts/verify-uuid-ui.mjs`): not run.
- Docker and PostgreSQL: `V65` was not applied to a real PostgreSQL. The test configuration defaults to H2 in PostgreSQL mode (read in code).
- Database ID tools: PostgreSQL, MySQL, MariaDB, Oracle, SQL Server, MongoDB and Redis output was not executed against live servers.
- Code generators: PHP, Ruby and Go are not installed on the Windows machine. C#, Kotlin, Rust, Dart, Spring, Hibernate and Next.js templates have no full project build (`UUID_TOOLS.md`).
- No result for `tsc`, ESLint or Prettier on the current tree is recorded here.

## Gaps and mismatches noticed

- `code-tools.test.ts` looks for `python3` only. On a machine that has only `python`, its Python compile and run tests are skipped. Its Ruby, Swift and Java checks are also skipped when the tool is missing, so a passing run does not show that they ran.
- `docs/AGY_PROGRESS_UUID.md` is stale: "Remaining" still lists the `V65` seed, `UuidSeedApiTest`, the UI script and `UUID_TOOLS.md`, which all exist.
