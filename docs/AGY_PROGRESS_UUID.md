# UUID & ID Generators (uuid-id-generators): progress notes (resume file)

Brief: docs/UUID_TOOLS_BRIEF.md. Manifest: docs/uuid-tools-manifest.json (280 tools, 12 groups). Seed: Flyway V65 (`V65__uuid_id_generators.sql`, name must end with `__uuid_id_generators.sql` for SeededToolFamilies).

## Architecture (decided)
- Engines: `shadowtools/frontend/src/tools/client/uuid/` (`core/` shared, `groups.ts` mirrors the manifest, `tools/<family>.ts` export `Record<string, IdTool>`, `index.ts` -> UUID_TOOLS + UUID_ENGINES).
- One `IdTool` spec per slug (core/spec.ts): nameKh, overview/use/limit pairs, options, samples, related, refs, run.
- Randomness/clock only via `env` (core/env.ts) so docs/tests are deterministic (`withDeterministicEnv`).
- Base64/Base64URL/Base58/Base62 conversions reuse `src/tools/client/encoding/core/base-codecs.ts`; SQL dialect quoting reuses `src/tools/client/sql/core/dialects.ts`.
- Docs: `src/tools/docs/uuid/` generated from specs + per-group templates (`templates.ts`) + captured outputs (`expected-outputs.json`, 560 verified examples).
- Errors & notices: `fail(key, vars)` -> i18n `uuidTools.errors.<key>` and `uuidTools.notices.<key>` (`parts/uuid-tools.{en,kh}.json`).
- Client category key `"uuid-id-generators"` in `slugs.ts`; DB group slugs prefixed `uuid-` (`dbGroupSlug`).
- Existing: `uuid-generator` (kept, `dev/security.ts` now delegates to `uuid/core/uuid.ts`; dead `ulid-generator` removed from `dev/security.ts`), `sql-uuid-generator` (linked into `uuid-database-id-tools`), `password-generator` (linked into `uuid-random-id-generators`; owned by Crypto).

## Done
- All 12 engine families (280 tools): uuid-gen (17), uuid-analysis (15), uuid-convert (28, reusing Encoding base codecs), dist-gen (21), dist-analysis (25), random (24), business (33), database (21, reusing SQL core), barcode (20), bulk (26), code (21), learn/reference (29).
- Unit tests across 14 test files (377 tests passing): uuid-core, uuid-convert, ids-core, dist-tools, random-tools, business-tools, database-tools, check-core, barcode-tools, bulk-tools, code-tools, learn-tools, all-tools, docs.test.
- `dev/security.ts` cleaned (`uuid-generator` delegates to new UUID core, dead `ulid-generator` removed; dev golden tests pass).
- i18n parts `uuid-tools.{en,kh}.json` (44 error keys + 3 notice keys) registered in `parts/index.ts`; i18n tests pass.
- Workspace screens (`screens/uuid/index.ts` + `notices.tsx`), `screens/index.ts`, `family-samples.ts`, `sensitive.ts` (`hashids-encoder-decoder`, `session-id-generator`, `cryptographically-secure-id-generator`), and `docs/registry.ts` (`UUID_DOCS`) wired.
- `scripts/load-uuid-ts.mjs` and `scripts/capture-uuid-outputs.mjs` written; 560 doc outputs captured and verified.

## Remaining
- Generate Flyway `V65__uuid_id_generators.sql` via `scripts/export-uuid-specs.mjs` and regenerate `client-manifest.json` (+ backend copy).
- Write `UuidSeedApiTest.java` and verify existing backend tests (`CategoryApiTest`, `CategoryHierarchyApiTest`, `CategorySecurityApiTest`, `PdfPlatformSecurityTest`, `XmlSeedApiTest`, `YamlSeedApiTest`, `SqlSeedApiTest`).
- Write `scripts/verify-uuid-ui.mjs`, `docs/UUID_TOOLS.md`, and `docs/UUID_VERIFICATION.md`.
- Run all quality gates (`tsc --noEmit`, `eslint src --max-warnings 0`, `prettier --check`, `npm run i18n:check`, full `vitest run --maxWorkers=2`, backend `mvn` tests).
