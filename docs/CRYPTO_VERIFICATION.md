# Encryption & Hashing: verification

Date: 2026-12-24. Decisions and per-tool limits are in `CRYPTO_TOOLS.md`.

The results below are the ones observed by the lead on Windows. Nothing was run while writing this file (no tests, builds or scripts), because of an antivirus alert on the bank PC. Source files were only read.

## Results observed

| Check | Result |
| --- | --- |
| Backend `mvn test` | 449 tests, 0 failures. This run was before the later frontend-only edits. |
| Crypto and docs vitest | 14 files, 128 tests passed |
| Crypto example outputs | captured for 277 tools |
| Nginx vitest | 11 files, 339 tests passed |
| Full frontend vitest | 5535 passed, 8 failed, 8 skipped |
| After the fixes for those failures | Python tests rerun and passed; slug tests passed. **The full suite was not rerun.** |
| eslint and prettier | clean at the time of the full run |
| Typecheck | no errors in `src` |

The AES-CMAC argument order was fixed and checked against RFC 4493. `src/tools/client/crypto/__tests__/cmac.test.ts` holds one vector (the one-block message); the other RFC 4493 message lengths are not in that test.

## What the tests in the tree cover

This section comes from reading the files. It is not a separate run.

- `coverage.test.ts`: every slug in `docs/crypto-tools-manifest.json` has an engine or is in `LINKED_SLUGS`, and no engine is outside the manifest.
- `CryptoSeedApiTest.java`: each manifest tool is seeded as `CLIENT_SIDE` and `READY`, has EN and KH names, is in the client manifest and is placed under Encryption & Hashing, in 15 groups. It is part of the backend test suite; no separate result for it was recorded here.
- Recorded examples: `src/tools/docs/crypto/catalog.json` and `examples.json` each hold 277 tool entries.

## Ownership note

`hmac-secret-generator` and the RSA, ECC, Ed25519 and Ed448 key pair generators are routed by the JWT tool family, although the brief names the Crypto agent as owner. The engines are in the Crypto folder.

## Unverified

- Browser checks (`scripts/verify-crypto-ui.mjs` and manual use): **not run**.
- Docker rebuild: **not run**.
- Applying migration `V63__crypto_tools.sql` to PostgreSQL: **not run**. The seed test uses H2 in PostgreSQL mode, which does not prove the migration applies on PostgreSQL.
- Full frontend vitest after the last fixes: **not run**.
- Backend tests after the later frontend-only edits: **not run**.
- eslint, prettier and typecheck results are from the full run; they were not confirmed again after the later fixes.
- Khmer text quality was not reviewed by a reader as part of these checks.
- Performance and memory limits (256 MiB file operations, benchmarks) were not measured here.

## To finish on a machine where running is allowed

1. `npx vitest run --maxWorkers=2` in `shadowtools/frontend`.
2. `npx tsc --noEmit`, `npx eslint src --max-warnings 0`, `npx prettier --check "src/**/*.{ts,tsx}"`, `npm run i18n:check`.
3. Rebuild the containers, let Flyway apply V63 to PostgreSQL, then run `scripts/verify-crypto-ui.mjs`.
