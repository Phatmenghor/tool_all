# Verification report (spec section 21)

Date: 2026-12-22, macOS, Docker Desktop. Branch `development` at `9450f14` plus the uncommitted fixes listed below.
Only counts from commands run in this session are given. Anything not run is marked **not verified**.

## Automated tests

| Area | Command | Result |
|---|---|---|
| free-api | `mvn test` in `shadowtools/free-api` | 245 tests, 0 failures, 0 errors, 0 skipped |
| free-api endpoint coverage | `EndpointCoverageTest` | 275 public operations answered, no 5xx and no unrouted paths |
| frontend | `npx vitest run` | two clean runs in a row (109 files, 1,136 tests); after the PowerPoint change one more run: 110 files, 1,142 tests passed |
| frontend type check | `tsc --noEmit` | no errors in `src` (the only errors are in the stale, git-ignored `.next/types`) |
| frontend lint | `eslint src` | 0 errors, 190 warnings (193 before 3 safe auto-fixes) |
| shadowtools backend | `mvn test` | 0 failures, 0 errors (run after the PowerPoint change) |
| worker | tests | **not verified** |

`/internal/settings` (GET and PUT, 2 operations) is the service-bridge route, guarded by the service token, so it stays out of the public docs. That is why 277 operations are exposed and 275 are public.

## Stack (Docker)

postgres, redis, resource-storage, worker, backend, frontend and free-api all report healthy. Site at `http://localhost:3000`.

## UI check of the free-api screens (built-in browser, signed out)

Checked: Docs and Playground tabs. Playground Send on `GET /ecommerce/products` returned 200 in 83 ms. Response views JSON, Table, Headers and Raw all render. Light and dark theme work. English and Khmer work. Mobile width (375 px) renders with the tab bar scrollable.
Not verified: every button, dialog, pagination, search and filter; the signed-in My API Keys and Dashboard flows (key create, disable, enable, extend, regenerate, revoke; statistics); the admin free-api panel; tablet width.
Findings (not fixed):
- Khmer UI shows the English "Please sign in to continue." message.
- The "Search endpoints" box keeps an English accessible name in Khmer.
- Signed out, My API Keys and Dashboard log a 401 `fetchKeys` error to the console.

## External image and video providers

free-api generates its sample images locally and serves a bundled video, so it has no external provider. Provider upload and fallback live in the movie backend (`VideoProviderHttp`, PeerTube). **Not verified**: no provider credentials or running movie stack were used here.

## Defects found and fixed during this run (uncommitted)

1. `shadowtools/frontend/scripts/generate-client-manifest.mjs` still looked for `CLIENT_CATEGORY_SLUGS`; the constant was renamed to `CLIENT_CATALOG_SLUGS`. The Docker frontend build failed at `prebuild`. The generated manifest is identical after the fix.
2. `docker-compose.yml`: the `free-api` service did not set `SPRING_PROFILES_ACTIVE=prod`, so it used the `local` profile and connected to `localhost:5432` inside the container. Fixed. Also added an optional `SWAGGER_ENABLED` passthrough (default `false`). With it off, the UI correctly falls back to the saved contract and shows "API unavailable".
3. `.env` (local, git-ignored): added `FREE_BRIDGE` (required in prod, was missing) and `SWAGGER_ENABLED=true`.
4. Three lint warnings auto-fixed.

## PowerPoint to Images moved to the browser (requested)

`powerpoint-to-images` is now `CLIENT_SIDE` (291 client tools, 1 `SERVER_API` free-api, 0 `SERVER_WORKER`). The free-api playground was left unchanged.
- Frontend: `pptxToImages` in `office-to-pdf.ts` (pptx-preview + html2canvas), handler in `client/office/pptx.ts`, PNG or JPG, DPI 50-200, slide range, ZIP of `slide-NNN.png|jpg`.
- Backend: migration V52 sets the strategy, V53 rewrites the page copy that said LibreOffice on the server. The worker and its `powerpoint_to_images` code were kept; the job-pipeline tests switch the tool to the worker strategy for the test and restore it.
- Checked in the browser with `testing/images/document-office-tools/powerpoint-to-images.pptx`: 2 slides came out as `slide-001.png` and `slide-002.png` in about 1 s, title and shapes drawn.
- Limits: browser drawing is not LibreOffice, so fonts, charts and effects can differ. A deck generated with pptxgenjs showed "This presentation has no slides." in this tool and in the existing PowerPoint to PDF tool (cause not found, so not fixed). JPG output, a custom DPI and the slide range were not run in the browser; unit tests only cover input validation.

## Still open

- 190 lint warnings: about 130 are React hook rules (`set-state-in-effect`, `refs`, `immutability`), 17 `no-explicit-any`, 34 unused vars (mostly test helpers). Left as they change behavior.
- Reword the generated one-line comment headers in the ShadowTools frontend (handoff item 7): not done.
