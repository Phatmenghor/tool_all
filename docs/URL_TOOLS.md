# URL Tools (Developer Tools -> URL Tools)

Subcategory `url-tools` under `developer-tools`: **407 new tools** in 17 groups, plus 31 link entries (30 existing tools from Encoding, Nginx, API, XML and Data Generators that are only linked, never rebuilt or moved). The owner's list is `URL_TOOLS_SPEC.md`; the machine-readable plan is `url-tools-manifest.json`; the build brief is `URL_TOOLS_BRIEF.md`; test evidence is in `URL_VERIFICATION.md`.

## Groups

| Group | Slug | New tools | Linked | Listed |
|---|---|---|---|---|
| URL Encoding & Decoding | `url-encoding-decoding` | 2 | 10 | 12 |
| URL Parsing & Analysis | `url-parsing-analysis` | 23 | 0 | 23 |
| URL Builders & Generators | `url-builders-generators` | 28 | 2 | 30 |
| URL Query Parameter Tools | `url-query-parameter-tools` | 22 | 2 | 24 |
| URL Formatting & Normalization | `url-formatting-normalization` | 26 | 0 | 26 |
| URL Validation & Verification | `url-validation-verification` | 24 | 1 | 25 |
| URL Shortening & Expansion | `url-shortening-expansion` | 15 | 0 | 15 |
| URL Redirect & HTTP Checking | `url-redirect-http-checking` | 18 | 7 | 25 |
| URL Security Tools | `url-security-tools` | 31 | 0 | 31 |
| SEO URL Tools | `seo-url-tools` | 26 | 2 | 28 |
| UTM & Marketing URL Tools | `utm-marketing-url-tools` | 23 | 0 | 23 |
| URL Extraction & Bulk Processing | `url-extraction-bulk-processing` | 38 | 0 | 38 |
| Domain & Hostname Tools | `domain-hostname-tools` | 21 | 2 | 23 |
| URL Pattern & Routing Tools | `url-pattern-routing-tools` | 22 | 0 | 22 |
| Special URL & Protocol Tools | `special-url-protocol-tools` | 27 | 2 | 29 |
| Programming & Integration | `programming-integration` | 24 | 0 | 24 |
| Learning & References | `learning-references` | 37 | 3 | 40 |
| **Total** | | **407** | **31** | **438** |

`url-encoding-validator` is linked into two groups (Encoding and Validation), so the 31 link entries are 30 distinct tools.

## Modes

| Mode | Tools | Where it runs |
|---|---|---|
| `client` | 360 | Pure browser. Nothing is uploaded. |
| `server-network` | 32 | Browser engine that calls the existing SSRF-safe scanner (`/api/v1/public/scan/*`). Bulk runs: at most 25 URLs, sequential, with progress and a stop button. Loopback/private targets are refused by the server and the tool offers a "check from this browser" probe (no-cors fetch, reachable or not only). |
| `server-rdap` | 5 | `POST /api/v1/public/scan/rdap` (fixed host rdap.org, contact data dropped). |
| `server-shortlink` | 10 | Short-link service `/api/v1/public/short-links`; redirect page `/s/[code]`. No IP or user agent is stored. |

All 407 are registered as client engines (`CLIENT_SIDE`, engine code = slug) like the Nginx scan tools; the server-mode ones call their endpoint from the engine.

## Where things live

| Part | Path (under `shadowtools/`) |
|---|---|
| Typed specs, one module per area | `frontend/src/tools/client/url/tools/*.ts`, helpers in `url/core/*` |
| Groups (EN + KH) | `frontend/src/tools/client/url/groups.ts` |
| Official references | `frontend/src/tools/client/url/core/links.ts` |
| Docs (14 sections, EN + KH) | `frontend/src/tools/docs/url/{index,samples,templates}.ts`, `expected-outputs.json` |
| Workspace screens | `frontend/src/workspace/screens/url/` (`slug-sets.ts` is generated) |
| Registries | `client/slugs.ts`, `client/index.ts`, `docs/registry.ts`, `workspace/lib/family-samples.ts`, `workspace/lib/sensitive.ts` |
| i18n error keys | `frontend/src/i18n/messages/parts/url-tools-{a,b,c}.{en,kh}.json` |
| Seed | `backend/src/main/resources/db/migration/V72__url_tools.sql` (generated) |
| Short links, RDAP | `backend/.../features/shortlink`, `features/scanner` (RDAP), `V73__short_links.sql` |
| Redirect page | `frontend/src/app/s/[code]/route.ts` |

## Regenerating

From `shadowtools/frontend`:

1. `node scripts/export-url-specs.mjs` checks manifest = `groups.ts` = engines, rewrites `slug-sets.ts` and `V72__url_tools.sql` (`--check` only verifies).
2. `node scripts/capture-url-outputs.mjs` rewrites `src/tools/docs/url/expected-outputs.json` (server-mode tools get a fixed note instead of an output).
3. `node scripts/generate-client-manifest.mjs` (also runs in `prebuild`).
4. `npx prettier --write` on the generated files.

## Standards and safety rules

- Web URLs are parsed with the WHATWG `URL`; generic URIs, relative references and anything `URL` rejects use a small RFC 3986 parser. Each tool's `limit` says where they differ. URI Templates follow RFC 6570 levels 1-4, robots.txt follows RFC 9309, Punycode/IDN reuses the Encoding family, public suffix data comes from `tldts` (a snapshot, not live).
- Credentials and sensitive parameters are masked by default and the tools that can carry them are `sensitive: true` (never kept in history or share links; 73 of them).
- Heuristic tools (suspicious URL, phishing, reputation, homograph, open redirect, SSRF risk) show the rules that fired and a score. They never say a URL is safe or malicious and consult no reputation database.
- Signed URL / S3 presigned tools use WebCrypto HMAC-SHA256 and AWS SigV4 locally; the key never leaves the tab or enters the output URL.
- Connection URL builders URL-encode credentials, mask the password unless revealed, and warn about passwords in URLs.
- Hard caps on bulk tools: 100,000 lines, 5 MB of text, chunked work.
