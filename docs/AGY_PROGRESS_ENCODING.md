# Encoding & Decoding tools: progress notes (resume file)

Brief: docs/ENCODING_TOOLS_BRIEF.md. Manifest: docs/encoding-tools-manifest.json (268 tools, 12 groups).

## Architecture (decided)
- Engines: `learning-mode/frontend/src/tools/client/encoding/` (`core/` shared codecs and helpers, `tools/*.ts` per family, `reference/`, `index.ts` exports ENCODING_TOOLS + ENCODING_ENGINES). One `EncTool` per slug (spec in core/spec.ts: nameKh, desc, use, options, samples[basic,advanced], limits, run).
- Errors are bilingual pairs via `fail(code, [en, kh], vars)` (core/errors.ts).
- Docs: generated from EncTool data + family templates (tools/docs/encoding/), examples captured from real engine output (expected-outputs.json) and verified by tests.
- Seed: scripts/export-encoding-specs.mjs generates backend migration `V62__encoding.sql` (name must end with `__encoding.sql` for SeededToolFamilies).
- Client category key: `"encoding-tools"` in slugs.ts.

## Done
- Step 1: core (errors, bytes, spec, io, base-codecs verified against RFC vectors). Loader script: learning-mode/frontend/scripts/load-encoding-ts.mjs.
- Step 2 (sub-agents, each reported tests passing in its own file, file-scoped eslint/prettier/tsc clean):
  - base/url/html/text-alt (50 tools): tools/{base,url,url-idn,percent,punycode,html,html-svg,text-*,enc-common}.ts, __tests__/base-url-html-text.test.ts (55 pass). Exports BASE_TOOLS, URL_TOOLS, HTML_TOOLS, TEXT_ALT_TOOLS.
  - numbers (36): tools/numbers*.ts, core/radix.ts, __tests__/numbers.test.ts (75 pass). Export NUMBER_TOOLS.
  - files + compression (46): tools/{files*,compress*}.ts, core/{filebytes,filesig,filetext,compress/*}.ts, __tests__/files-compress.test.ts (120 pass). Export FILE_TOOLS, COMPRESS_TOOLS. Bzip2/LZMA decode-only; Brotli feature-detected; Zstandard unavailable (inspect-only, compress only if browser CompressionStream supports zstd).
  - analysis (30) + references (25): tools/analysis*.ts, reference/*, __tests__/{analysis,reference}.test.ts (95 pass). Export ANALYSIS_TOOLS, REFERENCE_TOOLS.

## Update (later)
- All six engine groups finished; unicode (39 tests) and protocol (22) and strings tests pass. 263 engines (5 JWT slugs excluded: manifest marks them reuse "jwt-tools"; V64 JWT agent must link them into encoding group `api-network-and-protocol-encoding`).
- index.ts, slugs.ts key `encoding-tools`, client/index.ts, docs generator (tools/docs/encoding), expected-outputs captured (scripts/capture-encoding-outputs.mjs), screens, family-samples, registry, docs.test.ts pass.
- Seed: scripts/export-encoding-specs.mjs -> V62__encoding.sql (263 tools, 12 groups); EncodingSeedApiTest passes. The 4 slugs thought pre-existing (number-base-converter, file-to-base64 ...) never existed as rows, so they are created normally.
- Client manifest regenerated. verify-encoding-ui.mjs written (not run).

## Remaining
- Existing backend tests (CategoryApiTest CategoryHierarchyApiTest CategorySecurityApiTest PdfPlatformSecurityTest XmlSeedApiTest YamlSeedApiTest SqlSeedApiTest): fix stale counts (encoding subcategory pre-exists like sql-tools).
- Full gates: tsc (clean except others' jwt/uuid in-progress), eslint src, prettier --check, i18n:check, full vitest.
- docs/ENCODING_TOOLS.md and docs/ENCODING_VERIFICATION.md.
- Cleanup: old dev encoding tools (base64-encoder etc.) still served by dev/encoding.ts (kept on purpose for old URLs).
