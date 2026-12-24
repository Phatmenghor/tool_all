# API Tools verification

Written 2026-12-24. Nothing was executed while writing this file. "Observed" means the lead saw the result earlier that day on Windows. "Read in code" and "from older notes" items were not re-verified.

## Fixtures and coverage (read in code, not re-verified)

- `docs/api-tools-manifest.json` lists 579 tools in 21 groups. Ten are owned by XML, Encoding, Crypto or JWT and are linked into API Tools. The other 569 include the four existing JSON Schema tools.
- `V69__api_tools.sql` updates the four JSON Schema tools and links them into `api-schema-and-data-validation`. The seven legacy `json-to-*` converters stay in `api-tools` and are assigned to groups.
- `ApiSeedApiTest` checks the manifest and group counts, presence in the client manifest, `CLIENT_SIDE` and `READY`, EN and KH translations, placement under API Tools, the legacy converters, and that `free-api` stays in `free-apis`.
- Engine tests are in `shadowtools/frontend/src/tools/client/api/__tests__/` (18 files). `docs.test.ts` compares documented examples with engine output.

## Confirmed results (observed earlier on 2026-12-24, Windows)

| Gate | Result |
| --- | --- |
| Backend `mvn test` | 449 tests, 0 failures, including `ApiSeedApiTest`. |
| Full frontend Vitest | 5,535 passed, 8 failed, 8 skipped. This is the whole repository, not API Tools alone. |
| Full Vitest after the fixes | Not rerun. |

The eight failures came from these causes. No per-family split was recorded.

- Python detection, in API and JWT tests.
- Duplicate `json-schema` slugs between `json-tools` and `api-tools`.
- The crypto engine list.
- A load timeout.
- A missing Windows `canvas` package.

Fixes followed, but they are not confirmed by a full run.

## State after the fixes (read in code, not re-verified)

- The four `json-schema-*` tools are now listed only under `api-tools` in the client registry (`src/tools/client/slugs.ts`), so the API engines serve them. The API screens are imported after `json-developer`, so they override the older screen definitions.
- `curl.test.ts` now tries `python3` and then `python`.

## Older results (from `docs/AGY_PROGRESS_API.md`, not re-verified)

| Area | Recorded result |
| --- | --- |
| Request testing | 39 tests passing, with a fake `fetch` only. |
| Code generators | 127 tests passing. |
| cURL tools | 40 tests passing. |
| HTTP tools | 48 tests passing. |

The notes record no results for the other groups.

## Not verified

- Browser checks (`scripts/verify-api-ui.mjs`): not run.
- Docker and PostgreSQL: `V69` was not applied to a real PostgreSQL and no container checks were run. The test configuration defaults to H2 in PostgreSQL mode (read in code).
- `scripts/verify-api-tools.sh --native` and `--docker`: not run.
- PHP, Ruby and Go are not installed on the Windows machine, so their generated code has no toolchain check there.
- No result for `tsc`, ESLint, Prettier or `i18n:check` on the current tree is recorded here.
- Network tools: no run against a live server is recorded.

## Gaps and mismatches noticed

- `API_TOOLS.md` says the `--docker` script covers PHP, Go, Rust, C#, Kotlin, PowerShell, Spring, NestJS and Dart. `scripts/verify-api-tools.mjs` has Docker checks only for PHP, Go and one Nginx gateway configuration, and skips any whose image is not present locally.
- `codegen-tools.test.ts` and `verify-api-tools.mjs` still look for `python3` only. On a machine that has only `python`, their Python checks are skipped or omitted without a failure.
- Placement differs by layer. The database keeps `json-tools` / `json-schema` as the primary placement of the four JSON Schema tools (`V69`, `API_TOOLS.md`), while the client registry lists them only under `api-tools`.
- The API engines for those four tools declare different options from the older screen definitions in `json-developer.ts`, so behaviour on the existing URLs may have changed. The older engines in `client/json/schema.ts` appear to be unused now.
- `docs/AGY_PROGRESS_API.md` is stale: it still marks the client category as to do and has status for only some groups.
