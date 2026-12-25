# UUID & ID Generators (uuid-id-generators): progress notes (resume file)

Brief: docs/UUID_TOOLS_BRIEF.md. Manifest: docs/uuid-tools-manifest.json (280 tools, 12 groups, +2 linked reusedExisting: sql-uuid-generator, password-generator). Seed: Flyway V65 (`V65__uuid_id_generators.sql`).

## Status: COMPLETE (ready for coordinator review, DB migration, and browser UI run)

## Done
- **Engines (280 tools across 12 groups)**: `src/tools/client/uuid/` — uuid-gen (17), uuid-analysis (15), uuid-convert (28, reusing `src/tools/client/encoding/core/base-codecs.ts`), dist-gen (21), dist-analysis (25), random (24), business (33), database (21, reusing `src/tools/client/sql/core/dialects.ts`), barcode (20), bulk (26), code (21), learn/reference (29).
- **Existing tool cleanup**: `src/tools/client/dev/security.ts` `uuid-generator` now delegates to `src/tools/client/uuid/core/uuid.ts`; dead `ulid-generator` removed.
- **i18n**: `src/i18n/messages/parts/uuid-tools.{en,kh}.json` (44 error keys + 3 notice keys) registered in `parts/index.ts`; `npm run i18n:check` passes (4,508 keys).
- **Workspace wiring**: `src/workspace/screens/uuid/{index.ts,notices.tsx}`, `screens/index.ts`, `family-samples.ts`, `sensitive.ts` (`hashids-encoder-decoder`, `session-id-generator`, `cryptographically-secure-id-generator`, plus `salt` field), `docs/registry.ts` (`UUID_DOCS`).
- **Docs & captured outputs**: `src/tools/docs/uuid/` + `scripts/load-uuid-ts.mjs` + `scripts/capture-uuid-outputs.mjs` -> 560 deterministic engine-verified examples in `expected-outputs.json`.
- **Migration & backend tests**: `scripts/export-uuid-specs.mjs` -> `V65__uuid_id_generators.sql` (280 tools, 12 `uuid-`-prefixed groups, 2 links: `sql-uuid-generator`, `password-generator`; `uuid-generator` moved by V67). Regenerated `client-manifest.json` (frontend + backend copy). `UuidSeedApiTest.java` written; `CategoryApiTest.java` updated for V67 `uuid-generator` placement. All 8 Maven test classes pass (51/51).
- **Deliverables**: `scripts/verify-uuid-ui.mjs`, `docs/UUID_TOOLS.md`, `docs/UUID_VERIFICATION.md`.
- **Gates**: UUID scope 0 TSC errors, 0 ESLint warnings/errors, 100% Prettier clean, `i18n:check` clean, 21/21 Vitest files (410 passed, 1 skipped `javac` not on default `PATH`), 8/8 Maven test classes (51/51 passed).

## Coordinator-only remaining items (prohibited in this run)
- Apply `V65__uuid_id_generators.sql` and rebuild/restart stack.
- Run `node scripts/verify-uuid-ui.mjs --url http://localhost:3300` against running dev server with system Chrome.
- Repo-wide `tsc` / `eslint src` / `prettier --check "src/**/*.{ts,tsx}"` / full `vitest` once concurrent `api` and `color` agents finish their in-progress edits.
