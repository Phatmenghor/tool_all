# API Tools progress (brief: docs/API_TOOLS_BRIEF.md, manifest: docs/api-tools-manifest.json, 579 tools, 21 groups, Flyway V69)

## Status: DONE (ready for coordinator Docker + Chrome UI verification)

## Architecture (decided & implemented)
- Engines: `learning-mode/frontend/src/tools/client/api/` (core/*, tools/*, reference/*, manifest.ts, ui-meta.ts, index.ts exporting `API_TOOLS` + `API_ENGINES`).
- Client category key `"api-tools"` in `src/tools/client/slugs.ts` (569 owned slugs) + `src/tools/client/index.ts` + `client-manifest.json` (frontend + backend copy regenerated: 2,259 engines).
- Screens & safety: `src/workspace/screens/api/{index.ts,notices.tsx}`, `src/workspace/lib/sensitive.ts`, `src/i18n/messages/parts/api-tools.{en,kh}.json`.
- Docs: `src/tools/docs/api/{index.ts,templates.ts,example-output.ts,expected-outputs.json}` — 569 complete EN + KH 14-section docs with 1,138 deterministic engine-verified example outputs.
- Seed: `learning-mode/frontend/scripts/export-api-specs.mjs` -> `learning-mode/backend/src/main/resources/db/migration/V69__api_tools.sql` (565 new tools, 4 existing `json-schema-*` upgraded & linked, 10 `alsoInManifests` cross-family linked, 7 legacy `json-to-*` preserved and placed in groups, 21 groups with `api-learning-and-references` collision prefix, `free-api` untouched).
- Network tools send from the browser only (`fetch`/`WebSocket`/`EventSource`), `dryRun` option for docs/samples/tests, no server relay built (documented in `docs/API_TOOLS.md`).

## Completed in this continuation session
- Implemented missing **API Gateway & Integration** family (22 tools: `core/gateway.ts`, `tools/gateway-platforms.ts`, `tools/gateway-policies.ts`, `tools/gateway.ts`, `__tests__/gateway.test.ts`) reusing `yaml.stringify` and the shared Nginx AST builder (`src/tools/client/nginx/builders.ts`).
- Fixed bugs uncovered across earlier subagents' files:
  - `core/protojs.ts`: resolve string enum names before `protobufjs` `type.verify()` so `json-to-protocol-buffers` encodes enum fields cleanly.
  - `tools/testgen.ts` + `core/testmodel.ts`: mapped `boundaryCases`/`contractCases` `{ cases, notes }` to `{ tests, notes }` and ran path `{id}` boundary generation on GET/DELETE endpoints too.
  - `core/docrender.ts`: safe font-size fallback for heading levels 5-6 in `jsPDF`.
  - `core/testreport.ts`: fixed `time` -> `timeMs` field bug that caused `NaN ms` / `undefined` in `api-test-report-generator`.
  - `core/postman.ts`: Insomnia v4 collection auth inheritance, Bruno `isDefined` assertion parsing, Bruno `..` path sanitization, `.http` trailing `HTTP/1.1` stripping and non-request-line rejection.
  - `tools/security-2.ts`: fixed `{__q}` placeholder crash in `api-request-signing-tester` and timestamp verdict spacing in `api-timestamp-validation-tester`.
  - `tools/schema-json.ts`: backward-compatible `schema` option handling in `json-schema-validator` so legacy `json-tools` callers/tests stay green.
  - `tools/openapi-a.ts` + `tools/openapi-b.ts`: transitive operation usage in `openapi-schema-inspector` and top-level `$ref` unwrapping / omitting empty `$defs` in `openapi-to-json-schema`.
  - `tools/mock.ts` + `tools/mock-2.ts`: added Khmer names for `mock-api-server` and `mock-authentication-api`.
  - Removed stray debug test `zz-dm.test.ts`.
  - Fixed all remaining TypeScript and ESLint issues in `src/tools/client/api/**`, `src/tools/docs/api/**`, `src/workspace/screens/api/**`, and formatted with Prettier.
- Generated `ui-meta.ts` (569 tools), captured all 1,138 example outputs into `expected-outputs.json` with deterministic doc clock/PRNG wrapper in `example-output.ts`, and added `src/tools/client/api/__tests__/docs.test.ts`.
- Wrote `scripts/export-api-specs.mjs` and generated `V69__api_tools.sql`; added `ApiSeedApiTest.java` and updated `SeededToolFamilies.java`, `PdfPlatformSecurityTest.java`, `CategoryApiTest.java`.
- Wrote coordinator verification scripts: `learning-mode/frontend/scripts/verify-api-ui.mjs`, `scripts/verify-api-tools.mjs`, `scripts/verify-api-tools.sh`.
- Wrote `docs/API_TOOLS.md` and `docs/API_VERIFICATION.md`.

## Gate Results
- `npx tsc --noEmit`: 0 errors in API folders (3 unrelated errors in another agent's `color/` folder).
- `npx eslint src/tools/client/api src/tools/docs/api src/workspace/screens/api --max-warnings 0`: 0 errors, 0 warnings.
- `npx prettier --check` on API folders: 0 issues.
- `npm run i18n:check`: passed (4,508 keys verified).
- `npx vitest run --maxWorkers=2 src/tools/client/api/__tests__`: 18 files, 511 passed, 0 failed, 2 skipped (optional toolchains). Plus `docs.test.tsx` (9 passed) and `json-developer.test.tsx` (342 passed) -> 20 files, 862 passed, 0 failed.
- `./scripts/verify-api-tools.sh --native`: 1,138/1,138 examples passed, 8/8 available native toolchains passed, 1 skipped (`javac` outside sandbox).
- Backend Maven (`ApiSeedApiTest`, `CategoryApiTest`, `CategoryHierarchyApiTest`, `CategorySecurityApiTest`, `PdfPlatformSecurityTest`, `XmlSeedApiTest`, `YamlSeedApiTest`, `SqlSeedApiTest`): 51/51 passed, 0 failures, 0 errors.

## Remaining (coordinator only)
- Run `./scripts/verify-api-tools.sh --docker` (PHP, Go, Nginx, etc. in throwaway containers).
- Run `cd learning-mode/frontend && node scripts/verify-api-ui.mjs --url http://localhost:3300` against a live dev server in Chrome.
- Apply `V69__api_tools.sql` and rebuild Docker containers when integrating all families.
