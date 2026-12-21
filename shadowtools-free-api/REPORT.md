# Local verification report

The requested checkout is D:/Development/tool_all on test/full-tool-verification. Writes were denied twice. Work was staged in a separate review workspace against the current files, including uncommitted changes. The patch passed git apply --check against the original checkout. Nothing was pushed or published.

## Coverage

| Measure | Result |
| --- | --- |
| Appendix inventory | 273 unique method and route pairs |
| Controller mappings | 273 including uploads, random media and streaming |
| Public OpenAPI operations | 273 unique IDs, generated navigation snapshot checked |
| Successful HTTP operations observed | 273 on loopback Spring Boot with H2 |
| CRUD | 27 resources exercised through all seven standard methods |
| Groups | 36 counting 27 CRUD groups, keys, auth, files, sandbox, random, two action groups and two dashboards |
| Sample rows | 9,982 across 27 collections, verified by list totals. Images excluded |
| HTTP verification | 655 JSON response checks passed, 0 failed. Additional binary and semantic assertions passed |
| Website backend | 99 passed, 0 failed, 0 skipped across 15 Surefire suites |
| Free API backend | 1 passed, 0 failed, 0 skipped in the controlled clock suite |
| Frontend | 1,093 passed and 29 failed on the first full run of 1,122. The five failed files were rerun. Final per-test results were 1,121 passed, 1 failed, 0 skipped. All three new component tests passed |
| TypeScript | tsc --noEmit passed |
| Build | Both JARs produced. Next 16.4.6 compiled and produced a standalone server using a temporary config with workerThreads true, cpus 2, useTypeScriptCli false. Default worker spawning hit EPERM |
| Deployment | docker compose --profile free-api config --quiet passed. Engine access denied. PostgreSQL and Redis integration skipped |
| Browser | Chrome and Edge failed to start with Windows access errors. No real browser passes or screenshots |

The fixture-dependent frontend failures passed after copying the missing repository fixture directories and rerunning. One existing option-spec Vitest test still reports spawnSync node.exe EPERM. Its exact child command, node scripts/sync-client-option-specs.mjs --check, passed directly. Both generation scripts ran on a copy. No new browser engine was registered.

## Evidence and limits

- matrix.csv records each operation, controller, documentation ID and live success. inventory.py, verify.py, check.py and snapshot.py reproduce route comparison and test logic. The suite tests positive and negative behavior but does not prove complete field and action semantics. Additional actions include smoke tests that only assert the status, response envelope and presence of data.
- Created two keys for owner A and one for owner B. A change to product 1 remained invisible to guests and both other keys. Cross-owner access returned 404. Rotation invalidated the old key and retained the override. Reset restored the sample. Movie deletion markers stayed isolated. Account and practice credentials were tested separately.
- Verified immediate expiry before cleanup, idempotent cleanup, extension, disabled and revoked keys. An eight-request concurrent check with four remaining guest slots produced four 200 and four 429 responses. Changing maintenance returned 503 without a rebuild. Tested basic limits only.
- Verified PNG signatures, multipart single and multiple upload, listing, download, isolation and deletion. WebM routes returned the expected container signature. Playback, seeking, external fallback and realistic media quality remain unverified. One original clip and generated illustrations provide limited variety.
- Direct website HTTP checks returned 200 for /free-api, docs, playground, my-keys, dashboard, login and JSON Formatter. Anonymous admin access redirected to login. Anonymous management requests returned 401. An isolated website login read and saved settings, created and deleted a key, and received a masked list. A sandbox key failed platform administration. With the service stopped, management returned 503 and website login and JSON Formatter still worked. Preflight for http://localhost:4000 succeeded and exposed X-RateLimit-Remaining.
- Local review URLs are http://localhost:4000/free-api, http://127.0.0.1:18081/api/v1/public/tools/free-api and http://127.0.0.1:18082/api/v1/ecommerce/products. These processes and H2 databases are temporary. The test administrator password is ephemeral.

## Outstanding work before acceptance

1. Apply the patch in a writable checkout. Verify migrations, restart durability, Redis infrastructure, credentials, production proxy, forwarded client IP handling and external access. No production target was contacted.
2. Complete field-specific validation, business rules, joins, payment consistency after changes, role boundaries, reset integrity, uniform errors and schemas. Users with the sandbox key are treated as sandbox administrators when no practice bearer token is supplied. Practice reset tokens are returned directly for simulations. Do not use real personal data.
3. Expand administrative auditing, per-user and per-key quotas, metrics, error reporting, media budgets and sample controls. Settings cover switches, key counts, record limits, retention and request rates. Dashboard and owner UI share a basic management view. Detailed charts, exports, individual restore, custom expiry UI, usage and history controls are incomplete.
4. Finish English and Khmer copy, operation-specific OpenAPI schemas and examples, documentation fallback status, collection bodies and authentication, tutorial integration, four-language snippets, controls for request loading and response inspection, safe key selection, media previews and mobile navigation. The separate tutorial guide covers 19 topics. Collection imports, browser Send workflows, ads, accessibility and layout still require verification.
5. Implement full CI drift checks and expand negative, concurrency and end-to-end coverage. Verify all 21 appendix sections before treating this as release-ready.
