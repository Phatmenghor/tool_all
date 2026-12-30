# Data Generators (data-generators): progress notes (resume file)

Spec: docs/DATA_GENERATORS_SPEC.md. Manifest: docs/data-generators-tools-manifest.json (588 tools with engines, 23 groups, 8 reused existing tools + 6 legacy slugs re-implemented in place, random-time-zone-generator linked into a second group).

## Layout
- Engines: `learning-mode/frontend/src/tools/client/datagen/` (`core/` shared PRNG `rng.ts`, data banks `banks.ts`, field DSL `fields.ts`, formats `format.ts`, media writers `media.ts`; `tools/*.ts` one file per group family; `groups.ts` is the order/names source).
- Docs (EN+KH, generated from specs + `src/tools/docs/datagen/templates.ts` + captured outputs): `src/tools/docs/datagen/`. Regenerate outputs with `node scripts/capture-data-generators-outputs.mjs`.
- Workspace: `src/workspace/screens/datagen/`, samples in `src/workspace/lib/family-samples.ts`.
- i18n: `src/i18n/messages/parts/data-gen.{en,kh}.json`.
- Migration: `scripts/export-data-generators-specs.mjs` writes `docs/data-generators-tools-manifest.json` and `V70__data_generators.sql`. Backend test: `DataGeneratorsSeedApiTest`.
- UI check: `scripts/verify-data-generators-ui.mjs` (lead runs the full matrix at http://localhost:3000 after the rebuild).

## Status
See the bottom section "Final state" (updated at the end of the run).

## Honest limits
- WebP is a hand-written lossless VP8L writer limited to images with at most two colours per channel.
- mp4/webm video needs WebCodecs (browser only, cannot be exercised in vitest); the AVI (MJPEG) path is codec-free and tested.
- PDF text is Helvetica (Latin only); DOCX handles Khmer.
- Khmer option descriptions are composed from a word list, tool-name overrides are in `tools/index.ts` `KH_NAME_OVERRIDES`.

## Final state (this run)
- Implemented: 588 of 596 distinct tools have engines, EN+KH names/docs/option text, 2 samples each (1,176 captured example outputs in `src/tools/docs/datagen/expected-outputs.json`). The other 8 are the existing tools (lorem-ipsum-generator, json-data-generator, json-schema-generator, sql-test-data-generator, database-primary-key-generator, payment-reference-generator, http-header-generator, webhook-payload-generator), linked into their groups, not duplicated. random-time-zone-generator is registered once and linked into a second group.
- Six legacy Random & Generator slugs (fake-profile, mac-address, random-number, random-string, random-word, username) are re-implemented in place by V70 (they keep their old category and are linked into the new groups; manifest marks them `reuse: existing`).
- Migration: `V70__data_generators.sql` (23 `dg-` groups, 588 tool rows, 15 links). Client manifest regenerated (`npm run`-free: `node scripts/generate-client-manifest.mjs`).
- Tests: `src/tools/client/datagen/__tests__/{random,contract,synthetic-media}.test.ts` (21 tests) pass; wider run of src/tools/__tests__, src/tools/client/__tests__, src/workspace, src/lib plus datagen: 23 files, 627 tests pass. tsc: no datagen errors (2 unrelated errors in encoding/core/compress/bundled.ts from another agent). eslint --max-warnings 0 clean, prettier clean on my files, `npm run i18n:check` passes.
- Not run: backend `mvn` (DataGeneratorsSeedApiTest and CategoryApiTest totals with the six legacy linked tools are unverified), full `verify-data-generators-ui.mjs` matrix (needs rebuilt site at http://localhost:3000).

## Open
- Run mvn tests after V70 applies; adjust CategoryApiTest counts if the six legacy tools shift totals.
- Run `node scripts/verify-data-generators-ui.mjs --url http://localhost:3000` (4 variants x all tools) and fix failures.
- mp4/webm video generation is browser-only and unverified here; WebP is lossless two-colour only; PDF text is Latin only.
- Khmer wording is composed from a glossary and should get a native review.
