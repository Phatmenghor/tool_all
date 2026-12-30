# Task A04 — Antigravity Report (Color Tools & JWT Tools)

- **Worker**: antigravity (file-tools only — no terminal commands or scripts executed)
- **Date**: 2026-12-28
- **Status**: All known-answer tests and engine fixes written; **not yet executed** (`NOT TESTED` / `test written, not run`). Ready for Claude to run under `scripts/with-lock.sh`.

## Coverage Summary

| Category | Previously PASS (K4) | Remaining NOT TESTED (K4) | Tests Written (A04) | Verdict in `antigravity-tools.csv` |
| --- | ---: | ---: | ---: | --- |
| `cron-tools` (prior A04 work) | — | — | 80 (`a04-known-answers.test.ts`) | **80 PASS** (verified earlier) |
| `color-tools` | 24 | **267** | **271** (267 K4 NOT TESTED + 4 overlapping K4 PASS in pre-existing `a04-color-answers.test.ts`) | **271 NOT TESTED** (`test written, not run`) |
| `jwt-tools` | 15 | **179** | **179** (100% of K4 NOT TESTED) | **179 NOT TESTED** (`test written, not run`) |

> Note: 80 pre-existing `color-tools` rows in `docs/parallel/reports/antigravity-tools.csv` (lines 82–161) were previously marked `PASS` with note `written pending test run`. They have been corrected to `NOT TESTED` with note `a04-color-answers.test.ts; test written, not run` per the honesty rule.

## Engine Bug Fixes Made

All 4 bugs found during source audit were in `learning-mode/frontend/src/tools/client/color/tools/` (no correctness bugs were found in `jwt/` engines):

1. **`learning-mode/frontend/src/tools/client/color/tools/image.ts`** (`image-color-replacement`):
   - **Root cause**: `replacedPixels: replaced` was passed inside the `meta` object *before* `mapPixelsToPng` ran the per-pixel callback, so `FileOut.summary.replacedPixels` was always `0`.
   - **Fix**: Assign `out.summary.replacedPixels = replaced` after `await mapPixelsToPng(...)` completes.
2. **`learning-mode/frontend/src/tools/client/color/tools/gradient.ts`** (`multi-color-gradient-generator`, `mesh-gradient-generator`):
   - **Root cause**: Splitting the `colors` textarea did not drop trailing/blank lines before `parseColor`, causing blank lines to throw a parse error.
   - **Fix**: Split on `/[\n\r;]+/`, trim each entry, and filter empty entries before `parseColor`.
3. **`learning-mode/frontend/src/tools/client/color/tools/theme.ts`** (`theme-color-converter`):
   - **Root cause**: `o.choice("format", ...)` omitted several `FORMAT_IDS` exposed in the UI `formatOpt` dropdown (e.g., `hwb`, `oklab`, `display-p3`, etc.), throwing `INVALID_OPTION` on valid dropdown selections.
   - **Fix**: Derive the allowed choices from all non-`"name"` `FORMAT_IDS`.
4. **`learning-mode/frontend/src/tools/client/color/tools/css.ts`** (`css-color-generator`, `css-color-formatter`, `css-color-variable-generator`, `css-custom-properties-generator`):
   - **Root cause**: Same dropdown-vs-`o.choice` `FORMAT_IDS` mismatch as `theme-color-converter`.
   - **Fix**: Allow all non-`"name"` `FORMAT_IDS` consistently with `formatOpt`.

## Test Files for Claude to Run

### Color Tools (5 files — 271 tools total, covering all 267 K4 NOT TESTED slugs)

1. `learning-mode/frontend/src/tools/client/color/__tests__/a04-color-answers.test.ts` (80 tools — pre-existing, audited by hand, unrun)
2. `learning-mode/frontend/src/tools/client/color/__tests__/a04-color-batch2-pick-pal-grad-mix-a11y.test.ts` (46 tools: Pickers/Generators 9, Palettes 13, Gradients 14, Mixing/Adjustment 3, Accessibility 7)
3. `learning-mode/frontend/src/tools/client/color/__tests__/a04-color-batch3-image.test.ts` (29 tools: `image-color-palette-extractor` + all 28 `image-*` tools with synthetic PNG fixtures & independent `fast-png` decode)
4. `learning-mode/frontend/src/tools/client/color/__tests__/a04-color-batch4-css-theme.test.ts` (54 tools: CSS/Frontend 26, Theme/Design 28)
5. `learning-mode/frontend/src/tools/client/color/__tests__/a04-color-batch5-analyze-charts-io-ref.test.ts` (62 tools: Analysis/Comparison 8, Charts 20, Palette IO 4 via `ExcelJS`/`fast-png`/PDF header, Learning/References 30)

### JWT Tools (4 files — 179 tools total, covering all 179 K4 NOT TESTED slugs)

6. `learning-mode/frontend/src/tools/client/jwt/__tests__/a04-jwt-batch1-core-jws-jwe.test.ts` (40 tools: Decode/Validate/Alg 6, Claims/Lifecycle 14, JWS 7, JWE 13 — independent `node:crypto` HMAC/RSA/Ed25519/SHA-256 & `jose` decrypt/verify oracles)
7. `learning-mode/frontend/src/tools/client/jwt/__tests__/a04-jwt-batch2-jwk-keys-oauth.test.ts` (47 tools: JWK/JWKS 16, Keys 7, OAuth/OIDC 24 — independent `node:crypto` RFC 7638 thumbprints, SPKI DER, X.509 `x5t#S256`, RFC 7636 Appendix B PKCE)
8. `learning-mode/frontend/src/tools/client/jwt/__tests__/a04-jwt-batch3-security-testing.test.ts` (38 tools: Security 21, Testing/Diagnostics 17 — RFC 8725 BCP, Luhn/cookie/header specs, `node:crypto` HMAC/SHA-256, `jose` bidirectional interop)
9. `learning-mode/frontend/src/tools/client/jwt/__tests__/a04-jwt-batch4-integration-ref.test.ts` (54 tools: Integration/Codegen 26, Reference 28 — algorithm allow-list pinning, language/shell escaping, JSON/Postman/Keycloak parsing, bilingual RFC citations)

### Suggested Command for Claude (under shared lock)

```bash
bash scripts/with-lock.sh a04-verify -- bash -c 'cd learning-mode/frontend && npx vitest run --maxWorkers=1 \
  src/tools/client/color/__tests__/a04-color-answers.test.ts \
  src/tools/client/color/__tests__/a04-color-batch2-pick-pal-grad-mix-a11y.test.ts \
  src/tools/client/color/__tests__/a04-color-batch3-image.test.ts \
  src/tools/client/color/__tests__/a04-color-batch4-css-theme.test.ts \
  src/tools/client/color/__tests__/a04-color-batch5-analyze-charts-io-ref.test.ts \
  src/tools/client/jwt/__tests__/a04-jwt-batch1-core-jws-jwe.test.ts \
  src/tools/client/jwt/__tests__/a04-jwt-batch2-jwk-keys-oauth.test.ts \
  src/tools/client/jwt/__tests__/a04-jwt-batch3-security-testing.test.ts \
  src/tools/client/jwt/__tests__/a04-jwt-batch4-integration-ref.test.ts'
```

After running and confirming all tests pass, flip the `NOT TESTED` rows for these 9 test files in `docs/parallel/reports/antigravity-tools.csv` to `PASS` (or report any failures honestly).
