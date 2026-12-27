# URL Tools progress

## Agent A
SKELETON A READY: core/rfc3986.ts, core/url-common.ts

Done: all 122 client tools of encoding (2), parsing (23), builders (28), query (22), format (26), validate (21) in client/url/tools/{encoding,parsing*,builders*,query*,format*,validate}.ts; core (rfc3986, url-common, kit, info, normalize, uri-template, query-object, build, qsrc, csv); i18n url-tools-a.{en,kh}.json (errors); tests a-core (164), a-tools (47), a-samples (6); contract.test.ts passes for the 122 slugs (URL_ONLY).
Note: tldts ^7.6.10 added to package.json; package-lock.json NOT regenerated (no npm install was run).

## E (integration) - PHASE 1 done
Done:
- `client/url/groups.ts`: 17 groups (EN+KH names/descriptions), tool pairs in the owner's order (new tools plus the 31 linked entries, 30 unique `REUSED_EXISTING`), `URL_SLUGS` (407), `GROUP_OF`, `dbGroupSlug` (prefix `url-` unless already present).
- Registered `url-tools`: `slugs.ts` (407 slugs from the manifest), `client/index.ts` (`URL_ENGINES`), `docs/registry.ts` (`URL_DOCS`), `family-samples.ts`, `screens/index.ts` + `workspace/screens/url/{index,slug-sets}.ts`, `workspace/lib/sensitive.ts` (specs with `sensitive: true` -> generated `URL_SENSITIVE_SLUGS`). `client-manifest.json` (frontend + backend) regenerated (+407).
- `client/url/core/links.ts` CREATED BY E (it did not exist and docs need `LINKS`): shared official references by key (rfc3986, rfc3987, rfc6570, rfc9309, whatwg-url, mdn-*, google-*, owasp-*, aws-sigv4, ...). A/B/C: use these keys in `refs`; append a key there before using a new one (append only).
- Docs: `tools/docs/url/{index,samples,templates}.ts` + `expected-outputs.json` (empty `{}` until capture runs). Server-mode tools get a fixed note instead of a captured output.
- Scripts: `export-url-specs.mjs` (`--check` verifies manifest/groups/engines; otherwise writes `V72__url_tools.sql` and `slug-sets.ts`), `capture-url-outputs.mjs`, `verify-url-ui.mjs`, `load-url-ts.mjs`.
- Backend: `UrlSeedApiTest` (not yet run: needs V72). CategoryApiTest counts are manifest-driven (`SeededToolFamilies` reads `url-tools-manifest.json` once `__url_tools.sql` is applied), so no number to edit; to be confirmed when it runs.
- `url/__tests__/contract.test.ts`: manifest/groups/CLIENT slugs always run (5 pass); engine, slug-set, spec and sample-run checks are `describe.skipIf(registry empty)` and are SKIPPED until A, B, C register tools (5 skipped now). Set `URL_ONLY=<prefix,...>` to check a subset.
Remaining (phase 2): run `export-url-specs.mjs`, `capture-url-outputs.mjs`, prettier the generated files, run UrlSeedApiTest + CategoryApiTest, docs test (docs.test.ts), `docs/URL_TOOLS.md`, `docs/URL_VERIFICATION.md`, full gates.

## D (backend: short links + RDAP)
Done:
- Flyway `V73__short_links.sql` (`short_links`, `short_link_clicks_daily`; column is `click_date`, not `day`, because `day` is reserved in H2). No IP, user agent or referrer column.
- `features/shortlink` (controller `PublicShortLinkController`, `ShortLinkService`, `ShortLinkCleanup` (daily 03:30 UTC, removes links 30 days after expiry), `ShortLinkTargetValidator`, repositories, DTOs).
- `features/scanner`: `POST /api/v1/public/scan/rdap` (`PublicRdapController`, `RdapScanService`, DTOs). Rate-limit routes added in `api-rate-limits.yml`. `/api/v1/public/**` is already permitted in `SecurityConfig`, no change needed.
- Tests: `ShortLinkApiTest` (14), `ShortLinkServiceTest` (6), `RdapScanTest` (10), all green.
Final full run: 489 tests, 3 UrlSeedApiTest tests (agent E, 2 fail: need V72__url_tools.sql which is not generated yet), everything else green.

## C (routing, protocols, code, learn, network, shortlink, /s/[code])
Done (client/url/tools): routing.ts + routing-gen.ts (22 tools), protocols.ts + protocols-db.ts (27 tools); core/c-kit, c-pattern, c-route-style, c-urlpattern, c-conn; tests c-routing, c-protocols, c-spec; i18n part url-tools-c (errors so far).
Remaining: code.ts (24 generators, compile checks), learn.ts (37 references), network.ts (37 server tools), shortlink.ts (10), /s/[code] route, i18n keys, gates, final report.

## B (security, seo, utm, extract, domain) - DONE
- 124 client tools implemented: security 30, seo 23, utm 23, extract 35 (12 extractors + bulk/list tools), domain 13.
- Files: tools/{security,security-net,security-sign,seo,seo-sitemap,seo-map,utm,utm-common,utm-more,extract,extract-bulk,extract-export,domain}.ts, core/b-*.ts, __tests__/b-security.test.ts + b-tools.test.ts, parts/url-tools-b.{en,kh}.json (error keys only).
- Gates: scoped tsc clean, eslint --max-warnings 0 and prettier --check clean on my files, i18n:check passes, contract test with URL_ONLY (124 slugs) passes, 50 own tests pass.
- Not done / caveats: no browser run; full-repo tsc currently stops on a syntax error in tools/learn-a.ts (agent C); xlsx export tested only through sample run in jsdom; PSL is the tldts snapshot.

## C - DONE (157 tools: 110 client + 37 network/rdap + 10 short link)
- Implemented: routing (22), protocols (27), code (24), learn (37), network (32 + 5 rdap), shortlink (10), route `/s/[code]` (app/s/[code]/route.ts: server-side resolve, 307/303 with Referrer-Policy no-referrer, no-store, noindex, password form, 404/410/429 pages). Gates: tsc clean, eslint 0 warnings, prettier clean, i18n:check passes, contract.test.ts (URL_ONLY = all C slugs) passes, 109 C tests pass.
- Generated code verification (real runs, output compared with the "Expected output" header of every program):
  - COMPILED/RUN OK: Java (javac+java), Spring (javac against real spring-web/core/context 6.2.19 jars from ~/.m2, run), JavaScript (node), TypeScript (tsc --strict + node), Python (py_compile+run), Ruby 3.4 (run), Swift (swiftc+run), Dart (dart run). Next.js route files (tsc strict, React types only), Express route output and redirect Express output (node --check), Spring route output and Spring redirect controller (javac vs real jars), Vercel redirect JSON (parsed). 84 programs checked, 84 OK.
  - NOT compiled (toolchain missing on this Mac): C#, Go, Kotlin, PHP, Rust. Their generators are tested only for the expected URL text, and the tool `limit` texts say so. The nginx, Apache, Caddy, Netlify and IIS redirect snippets were not loaded into those servers.
- Network tools: real scanner calls (http/tls/dns) and RDAP; tested with mocks (15 tests). Bulk tools: <=25 URLs, sequential. Progress and stop need `toEngine` to pass `_signal` and `_progress` in the options (see below); without that the loop still runs sequentially but cannot be stopped from the UI.
- For agent A / E: (1) `core/spec.ts` toEngine should add `_signal: input.signal` and `_progress: (done,total,detail)=>input.onProgress?.(done/total*100, detail)` to the options passed to Opts (helpers read `o.raw._signal`/`_progress`). (2) Missing LINKS keys wished: mdn-cache, mdn-mixed-content, mdn-url-pattern, urlpattern, rfc2606, rfc6761, rfc9562, express/spring/next routing docs, DB driver docs, icann rdap. Learn pages currently use only existing keys.
- Not done: routing.ts is ~800 lines (not split); no browser run of the /s/[code] page (unit tested only).

## E - PHASE 2 done
- core/spec.ts `toEngine` now passes `_signal` and `_progress` (percent computed from done/total) to the options.
- core/links.ts: added mdn-cache, mdn-mixed-content, mdn-url-pattern, urlpattern, rfc2606, rfc6761, rfc9562, rfc4180, commonmark, icann-rdap, express-routing, spring-mvc-mapping, nextjs-routing.
- Gap: the 4 missing tools were real (403 + 4 = 407): short-url-qr-code-generator, short-url-alias-generator, nginx-redirect-rule-generator, apache-redirect-rule-generator. Implemented in tools/gap-tools.ts (registered in url/index.ts); qrSvg is now exported from builders-links.ts, the redirect generators reuse code-redirect.ts.
- Ran export-url-specs.mjs (V72 + slug-sets: 370 editor, 73 sensitive) and capture-url-outputs.mjs (720 outputs; the script now installs jsdom globals for HTML tools). Added __tests__/docs.test.ts; wrote docs/URL_TOOLS.md and docs/URL_VERIFICATION.md.
- Gates green: tsc, eslint, prettier, i18n:check, full vitest (6016 passed, 2 skipped), contract 10/10 and docs 7/7 with no filter, UrlSeedApiTest 3/3, CategoryApiTest 19/19, DataGeneratorsSeedApiTest 1/1.
