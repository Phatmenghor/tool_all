# Handoff: continue on another machine (2026-12-22)

Read this first, then continue the remaining tasks without stopping. Branch: `development`.

## Done and checked at handoff

- `shadowtools/backend`: feature layout, "catalog" naming, Redis-only rate limit / token blacklist / OTP, profile and cover uploads through Resource Storage, catalog data in `V51__catalog_data.sql`.
- `shadowtools/frontend`: `src/features/` layout; `tsc` clean; vitest 1,122 passed (104 files).
- `shadowtools/free-api`: all features on the full layers; 233 tests passed, 0 failed.

## Remaining

1. Frontend: run the full vitest suite twice in a row. `heic-preview` / `office-preview` have timed out under load before; make them stable.
2. free-api UI: check every button, dialog, tab, pagination, search and filter; EN and KH; light and dark; desktop and mobile. Fix what fails.
3. Verify media from external providers and the fallback when one fails.
4. Review the ESLint warnings in free-api frontend files (193 warnings across `src` at last count).
5. Write the verification report for spec section 21 with real counts only; say "not verified" where not checked.
6. `EndpointCoverageTest` now skips `/internal/*` routes (275 public operations). Confirm that `/internal/settings` is meant to stay out of the public docs.
7. Comments in the ShadowTools frontend are generated one-line headers; reword where unclear.

## Rules

- Follow the `shadowtools/backend` structure: controller, dto/{request,response,filter}, mapper, models, repository, specification, service + service/impl, component.
- One condition per block, with a blank line and a short comment before each step.
- Never commit `.env`. Ask before pushing.

## Running tests

Backend tests use H2 and run with `mvn test` in `shadowtools/backend` and `shadowtools/free-api` (the Maven images in Docker work too).
The ShadowTools integration tests also read `shadowtools/testing`, `frontend/src/tools/client-manifest.json` and `worker/app/tools/__init__.py`.
