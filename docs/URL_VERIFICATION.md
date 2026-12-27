# URL Tools: verification

Run on 2026-12-26 on the development Mac (Node 26, Java with Maven offline). Everything below was actually executed unless it is listed under "Not verified".

## Gates (shadowtools/frontend)

| Gate | Result |
|---|---|
| `npx tsc --noEmit` | clean |
| `npx eslint src --max-warnings 0` | clean |
| `npx prettier --check src scripts` | clean |
| `npm run i18n:check` | passed, 4509 keys (en = kh) |
| `npx vitest run --maxWorkers=2` (whole repo) | 268 files, 6016 passed, 2 skipped (the 2 skips are not in the URL family), 0 failed |
| `url/__tests__/contract.test.ts` with no `URL_ONLY` filter | 10 of 10 pass, none skipped: manifest = `groups.ts` = registered engines (407 tools, 17 groups, 31 links), 360 / 32 / 5 / 10 modes, every spec bilingual, every `related` slug and `refs` key exists, both samples of every client-mode tool run and repeat identically unless `volatile` |
| `url/__tests__/docs.test.ts` | 7 of 7 pass: 407 docs with all sections in EN and KH, unique overview and when-to-use texts, doc fields 1-to-1 with option specs, captured example output equals the real engine, editor/sensitive slug sets generated correctly, an engine per slug |

Tools that depend on the clock or randomness (`volatile`, for example the calendar link DTSTAMP, random URL generators, short-link tools) are only checked for a non-empty captured example, not for equal text.

## Backend (shadowtools/backend, `mvn -q -B -o -Dtest=...`)

| Test | Result |
|---|---|
| `UrlSeedApiTest` | 3 of 3 pass: 407 tools seeded as `CLIENT_SIDE`/`READY`, in `developer-tools` -> `url-tools` -> the right group, EN and KH translations, two workspace examples each, no duplicate slugs, 17 groups with EN and KH names, 31 link rows exactly once and the reused tools keep their own home, group counts = new tools + links |
| `CategoryApiTest` | 19 of 19 pass (counts are driven by the manifests, so V72 is included automatically) |
| `DataGeneratorsSeedApiTest` | 1 of 1 pass (unchanged family still correct) |
| `ShortLinkApiTest`, `ShortLinkServiceTest`, `RdapScanTest` (agent D) | 14, 6 and 10 pass; the last full backend run before V72 was 489 tests |

## Generated code (agent C, real toolchains on this Mac)

Compiled or run, and the output compared with the "expected output" header of each program: Java (javac + java), Spring (javac against the real spring-web/core/context 6.2.19 jars, then run), JavaScript (node), TypeScript (tsc --strict + node), Python (py_compile + run), Ruby 3.4, Swift (swiftc + run), Dart (dart run), Next.js snippets (type/parse checked).

## Not verified (said honestly in each tool's `limit`)

- **C#, Go, Kotlin, PHP and Rust generated code was not compiled**: those toolchains are not installed on this Mac. Their generators are tested only for the expected URL text.
- **Redirect snippets** (nginx, Apache, Caddy, Netlify, IIS, Spring annotations) were never loaded into a real server. Only the Express output is syntax checked (`node --check`) and the Vercel output is parsed as JSON. The nginx and Apache generators tell the user to run `nginx -t` / `apachectl configtest` before reloading.
- **No browser run yet**: `scripts/verify-url-ui.mjs` (4 variants per tool: desktop EN light, desktop KH dark, phone EN dark, phone KH light) was written and dry-checked (help text, unknown-tool assertion) but not executed against a running site. The `/s/[code]` redirect page is unit tested only. The coordinator runs the browser matrix after the stack is rebuilt; in that run the server-mode tools may report errors for samples that need a reachable public host.
- **Network, RDAP and short-link tools** are tested with mocks and stubbed clients (no real network in unit tests). A live check, after the rebuild, is: use URL Redirect Checker on `https://example.com/`, RDAP on `example.com` (rdap.org is queried by the backend), and create then open a short link.
- **Public suffix data** is the `tldts` snapshot installed in `package.json`, not live data. The xlsx export of the extraction tools is tested only through the sample run in jsdom.
- **Heuristic tools** (security, phishing, reputation, homograph, open redirect, SSRF risk) are heuristics: no verified reputation database is consulted, and their results never prove a URL safe or malicious.
- **V72 was generated, and the H2 test database applies it, but it has not been applied to the Postgres dev database yet** (the coordinator rebuilds the stack and applies migrations).

## Commands to repeat

```
cd shadowtools/frontend
node scripts/export-url-specs.mjs --check
npx vitest run --maxWorkers=2 src/tools/client/url/__tests__/contract.test.ts src/tools/client/url/__tests__/docs.test.ts
cd ../backend && mvn -q -B -o -Dtest='UrlSeedApiTest,CategoryApiTest' test
cd ../frontend && node scripts/verify-url-ui.mjs --url http://localhost:3300
```
