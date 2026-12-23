# Security review: scanner, category admin, Nginx tools

Reviewer: independent security pass, 2026-12-23, on branch `development` (live checkout). Scope: the public scanner API, the new admin/public category endpoints, and the new browser-side Nginx tools and docs viewer. Method: read the code, ran 317 hostile inputs against the live backend (`http://localhost:8081`), drove the admin API with an admin and an ordinary user, and fed hostile strings into every generator in unit tests.

Severity scale: High = exploitable by an outside user with real impact; Medium = needs a precondition or limited impact; Low = hardening; Info = noted, no action.

## 1. Summary

| # | Severity | Area | Finding | Status |
|---|---|---|---|---|
| F1 | High | Nginx generators | 26 generators let a text option inject extra directives into the generated config (`x; evil on;`) | Fixed centrally, tested |
| F2 | High | Copyable commands | `openssl s_client`, `dig`, `nslookup`, PowerShell and CORS commands put the host/origin unquoted (or in `"`/`JSON.stringify`) into a shell line; a host from a `?s=` share link could add a second command | Fixed, tested |
| F3 | Medium | Privacy | `isSensitiveTool` still matched only the old category slug, so after the category migration security tools (AES encryptor, SSH keypair, TOTP...) were saved in history and put in share links | Fixed, tested |
| F4 | Medium | Browser DoS | Regex testers run user regexes on the main thread: `(a+)+$` freezes the tab; a share link can pre-fill one | Mitigated (guard + caps). Residual open: no Worker kill switch |
| F5 | Medium | Scanner | Global scanner budget was consumed by requests already refused for the per-address limit, so one address could lock everybody out | Fixed + test (live backend needs a rebuild) |
| F6 | Medium | Backend | `/actuator/prometheus` (66 KB of JVM, pool and per-URI metrics) is readable without login | Open (owner decision, see section 6) |
| F7 | Medium | Auth | No lockout or slow-down on failed logins beyond 20 requests/min/IP (14 wrong passwords in a row all answered 401) | Open (pre-existing, not part of this work) |
| F8 | Low | Public API | `POST /public/tools/all` accepted any JPA property path in `sortBy`: ordering by hidden columns (`createdBy`, `status`), joins, or a 500 for an unknown name | Fixed + test |
| F9 | Low | Scanner | `{"method":null}` and `{"types":[null]}` returned HTTP 500 | Fixed + test |
| F10 | Low | Logging | `X-Request-ID` from the client was echoed and logged verbatim (log forging, ANSI escapes) | Fixed + test |
| F11 | Low | Browser DoS | One 200 MB line without newlines was run through the log regexes | Fixed (65,536 char line cap) |
| F12 | Low | Exports | CSV export did not neutralise `\t` / `\r` formula prefixes | Fixed + test |
| F13 | Low | Public API | Public category tree returns `code`, `status`, `plannedTools`, `implementedTools`; `plannedTools` reveals how many active but not yet usable tools exist | Open, informational (UI shows these counts) |
| F14 | Low | Browser state | Persisted workspace state (`st.workspace.v1`) is loaded without schema validation | Open (same-origin only) |
| F15 | Low | CORS | `allowedOriginPatterns("*")` with `allowCredentials(true)`: any origin is reflected with credentials. No cookies are used (Bearer header), so no CSRF today | Open, hardening |
| F16 | Low | Search | `%` and `_` are not escaped in LIKE searches (wildcard matching only, no injection) | Open, informational |
| F17 | Info | Scanner | Redirect-to-private could not be exercised end to end from the live stack because public redirectors (httpbin) refuse private targets themselves; covered by 37 hostile `Location` values in a unit test | Covered by test |

No SSRF bypass was found. 317 of 317 live inputs behaved as expected (appendix), and the two server errors found (F9) are fixed.

## 2. Scanner (`features/scanner`, `docs/api/scan.md`)

### What was tried and how it held

- **Address forms** (31 + 31 inputs): decimal, octal, hex, mixed, short (`127.1`), padded, overflow, full-width digits and dots, circled digits, IDEOGRAPHIC FULL STOP, IPv4-mapped/compatible/NAT64/6to4/Teredo/ULA/link-local/site-local IPv6, zone ids (`%25eth0`, `%eth0`), bracket abuse. All refused (`ADDRESS_FORM_NOT_ALLOWED`, `ADDRESS_BLOCKED` or `BAD_HOST`). Full-width forms are normalised by IDNA before the check, so they cannot smuggle a number form.
- **Authority confusion**: userinfo (`a@b`, `:@`), backslash, `#@`, `?@`, `host:80@127.0.0.1`, empty host, `http:127.0.0.1`, `//host`. Credentials and backslashes are refused outright; `#`/`?` tricks parse to the real host and are scanned as that host.
- **Ports**: 22, 25, 3306, 5432, 6379, 9200, 2375, 0, 65536, -1, `+80`, `080`, 20-digit. Only the allow-list passes (`080` is port 80, fine).
- **Schemes and control characters**: file, ftp, gopher, dict, ldap, jar, javascript, data, ws, upper/mixed case, CR/LF/NUL/TAB, `%0d%0a`, request-line smuggling. All refused; the path never reaches the socket with a control character.
- **Wildcard and rebinding DNS**: `localtest.me`, `lvh.me`, `*.nip.io`, `*.sslip.io`, `1u.ms` (`make-127-0-0-1-rr`), `rbndr.us` two-answer name, `burpcollaborator`. Every name that resolves to a private address is `ADDRESS_BLOCKED`; names that really are public (`vcap.me`, `localhost.run`, `1u.ms`) are scanned. Mixed public+private answers are refused as a rebinding signal and the connection is pinned to the validated address (unit tests `mixedPublicAndPrivateAnswerIsRefusedAsRebindingSignal`, `resolvesOncePerHopAndConnectsToThePinnedAddress`).
- **Redirects**: relative, absolute, protocol-relative (`//127.0.0.1/`, `///127.0.0.1/`), backslash forms, scheme switch (https to http, ftp, file, gopher), `javascript:`, opaque `http:127.0.0.1`, userinfo, bad ports, upper-case schemes, 301/302/303/307/308, loops, 10-hop chains, `maxRedirects` 0/6/-1. Every hop goes through the same guard; a blocked hop returns `REDIRECT_BLOCKED` with no connection. New regression test `ScannerSecurityReviewTest.hostileRedirectTargetsNeverGetConnected` (37 Locations).
- **Header injection**: the allow-list rejects Cookie, Authorization, Host, X-Forwarded-For, Transfer-Encoding, Content-Length, duplicate names, names with CRLF or trailing spaces, non-ASCII, control characters, values over 256 chars, more than 6 headers. Method is `GET|HEAD` only (CRLF and TRACE refused).
- **Large/slow/hostile responses** (existing tests, re-run): 5 MB body capped at 1 MiB without reading to the end, endless body, 300 headers, 20 KB header, slow-loris cut off by the total deadline, silent server hits the read timeout, compressed bodies are never decoded (`Accept-Encoding: identity`, `bodySample` omitted when encoded), so no decompression bomb is possible. Workers and queue are bounded (`SCAN_BUSY`).
- **TLS probe**: port allow-list enforced (22, 25, 80, 587, 3306, 5432, 6379, 2375 refused), literal and name checks identical to HTTP, one handshake per protocol with deadlines.
- **DNS**: only the configured public resolvers are asked (never the system resolver), reverse names of private/reserved ranges are refused (`1.0.0.127.in-addr.arpa`, `10.0.0.1`, `::1`, ip6.arpa), `ANY` and `AXFR` are not accepted types, max 9 types, label and name length checked. Replies go to the server's own socket so there is no amplification toward a third party. UDP uses a connected socket with a 16-bit random id.
- **Rate limit bypass**: live, 45 requests with a rotating `X-Forwarded-For`, a second run with no header, and a third with `X-Real-IP`, `Forwarded` and `X-Client-IP`: every run hit 429 at exactly the same count (29-30 allowed). `ClientIpUtils` uses `getRemoteAddr()` only. Caveat for production: the address is what Tomcat's RemoteIpValve resolves (`forward-headers-strategy: native`). The reverse proxy in front must overwrite or append `X-Forwarded-For`, and the trusted proxy range must contain only that proxy. Otherwise every visitor shares one budget (self-DoS) or, if a client-supplied header is trusted, limits can be dodged. Check this once on the real deployment.
- **Information leaks**: errors are fixed codes, the message never repeats the target, validation errors replace `rejectedValue` with `"null"`, no log line contains a target (grepped: only counters), `remoteAddress` is only ever a validated public address.

### Fixes made

- F5: `ScanLimiter.check` now takes the per-address budget first and the global budget second, so an address that is already refused does not drain the shared budget (`ScannerSecurityReviewTest.anAddressOverItsOwnLimitDoesNotUseUpTheGlobalBudget`). Note the global cap (600/min) can still be exhausted by many distinct addresses; that is inherent to a global cap.
- F9: `HttpScanService` treats a null method as GET; `DnsScanRequest.types` elements are `@NotNull` (`ScannerApiTest.nullMethodAndNullRecordTypeAreNeverAServerError`).
- F10: see section 5.

### Residual risks (Low, accepted)

- The scanner is an outbound request relay to public hosts on ports 80/443/8000/8008/8080/8443/8888 (HTTP) and 443/8443/465/636/853/993/995 (TLS). Limits: 20/10/30 per minute per address (Redis), 40/minute per address across the three (in-process), 600/minute global, 16 workers, 12 s deadline. The default User-Agent identifies the scanner. Keep the limits.
- Rebuild the backend to ship F5, F8, F9 and F10 (the live container predates them).

## 3. Category endpoints

- **Authentication and authorization**: all 12 `/api/v1/admin/categories/*` routes answered 401 without a token and with a garbage token, and 403 for a freshly registered ordinary user; `/api/v1/admin/tools/all` also 403. A doubled slash (`/categories//create`) is rejected by the firewall (401), so path-normalisation bypasses do not work. Regression test `CategorySecurityApiTest.everyAdminCategoryEndpointRefusesAnonymousAndOrdinaryUsers`.
- **Mass assignment**: unknown JSON fields are ignored and the DTOs contain no server-owned fields. Sending `level`, `code`, `isDeleted`, `createdBy`, `id`, `sortOrder` created a normal level-0 node with a derived code, a new id and the next sort order (checked live for each field and in `adminCreateIgnoresServerOwnedFieldsSoNothingCanBeMassAssigned`).
- **Validation**: slug pattern, name 2-120, parent not found is 404, bad UUID is 400, NUL byte in a name is 400, group cannot have children (422), translations only for `en`/`kh`, page size 1-100, sort field charset. SQL text in `search` and in names is stored/matched as data (parameterised queries; `x'); DROP TABLE tool_categories;--` was stored as a name and the table is intact). `sortBy` with `;` is refused by the charset rule.
- **Cycles and structure**: move into itself, into its own descendant, a subcategory under its own group, and a move that would exceed three levels are refused (422); moves with position 0 are 400 and a huge position is clamped. Tools cannot be left directly in a category. Reorder must list every child exactly once.
- **Delete rules**: a node with children, tools, or links is 409 `CATEGORY_NOT_EMPTY`; a deleted node releases its slug and code (soft delete with `deletedBy`). Unknown id is 404 (no IDOR: ids are random UUIDs and every endpoint is admin only).
- **Audit fields**: `createdAt/updatedAt/createdBy/updatedBy` are returned only in admin DTOs (`admin` flag in `CategoryMapper`); the public tree and tool JSON carry none.
- **Public leakage**: a category tree with only a planned tool, a tool linked into a public node, and an empty category were all invisible publicly: tree, list, node (404), `tools/all` search (0 hits), `tools/{slug}` (404), sitemap. The public tool list contains only `READY` and usable tools (407 of 407 usable at test time).
- **Rate limiting**: every admin category route has its own budget in `api-rate-limits.yml` (240 reads, 90 writes per minute per address). Not load-tested.
- Fixed F8 (public `sortBy` whitelist: `name, slug, createdAt, sortOrder, useCount, popularFlag`; anything else falls back to `createdAt`) in `CategoryServiceImpl.searchTools` with `CategorySecurityApiTest.publicToolSearchOnlyOrdersByDisplayColumns`.
- Open: F13 (planned/implemented counts and node `code`/`status` are public), F16 (LIKE wildcards), admin `sortBy` still accepts property paths (admin only; a bad name is a 500, no leak).
- Stored markup: names and descriptions containing `<script>` and `<img onerror>` were stored as plain text; React renders text, `introContent` is not rendered as HTML on public pages, and tool guide HTML is sanitised by jsoup on save and on read.

## 4. Frontend: injection and XSS

### Config injection (F1)

`Block.d()` and friends pass option text to `mkDirective` as raw arguments, so a value such as `5s; zz_injected on;` became a second directive. A new test (`src/tools/client/nginx/__tests__/injection.test.ts`) feeds 14 hostile payloads (`;`, newline, CRLF, `{ }`, `}\nserver {`, quote breakouts, backslash-quote, `$()`, backticks, YAML key and Dockerfile/bundle separators) into every text and textarea option of every generator (80 tools) and asserts: no extra nginx directive, no extra shell command, no extra YAML key, valid YAML. Before the fix 26 tools failed (timeouts, sizes, `backend`, `index`, `rate`, `zoneSize`, `resolver`, `uploads`, `clientMaxBody`...). Kubernetes ingress and Compose output stayed valid YAML with the payload kept as a quoted scalar.

Fix: one gate in `parser.ts`, `assertSafeRaw`, called by `mkDirective` for the directive name and every raw argument. A raw argument may contain words, `$var`, `${var}` and properly closed quoted strings; an unquoted `;`, `{`, `}`, `#` comment start, line break, NUL, an unclosed quote, or text glued to a closing quote is refused with a `ClientToolError` (shown as an input error). Quotes are only opened at the start of a word, matching nginx's lexer (a quote inside a word is a plain character, which is what the first version of the gate got wrong). `mkArg` now escapes backslashes so a value ending in `\` cannot close its own quote. Generators that already validated input keep their friendlier messages; the gate is the safety net.

### Shell commands (F2)

`diagnose/commands.ts` and `diagnose/http-tools.ts` now single-quote every user-derived value (POSIX and PowerShell), strip control characters and line breaks, and use PowerShell single quotes (no `$()` expansion) for the Windows CORS and Accept-Encoding commands; `JSON.stringify` is no longer used as shell quoting. 11 hostile hosts, URLs and origins (`;`, `&&`, `|`, `$()`, backticks, newline, quote breakout, Unicode quotes) are checked in `commands-injection.test.ts`. Other generators that emit shell (certbot, docker, cron) validate domains with `domainOpt`/`hostOk` and are covered by the injection test.

### Other checks

- `dangerouslySetInnerHTML`: only the theme bootstrap (constant), JSON-LD (`<` escaped) and tool guide HTML, which the backend sanitises (jsoup allow-list) on save and read. The new screens, report views, header/cert viewers and docs viewer render text only. External links use `rel="noopener noreferrer"`; doc links are asserted to be `https://` (`src/tools/docs/__tests__/security.test.ts`, which also scans copyable doc commands for `rm -rf /`, pipe-to-shell, `chmod 777`, `curl -k`, privileged containers, secrets).
- `?s=` share links: `decodeShare` accepts only known option names, checks `select` values, ignores textareas and secret fields, caps lengths and drops anything unexpected. `?tab=` and `#hash` only select a tab or call `getElementById`. No prototype pollution path found (values are read by own known keys; JSON.parse results are never merged into objects).
- htpasswd: username restricted to `[A-Za-z0-9._@-]{1,64}`, so no `:` or newline can add a second account line.
- Hostile certificates and `s_client` text: `x509.ts` is a non-recursive TLV reader; 4 GB lengths, indefinite lengths, 5,000 nested lookalikes, random bytes and 200 garbage PEM blocks all fail fast (`analyze/__tests__/hostile-input.test.ts`).
- CSV/Markdown exports: F12 fixed. Markdown rows escape `|` only (a newline in a message could add a row; low).
- No `eval`, `new Function` or dynamic script loading in the new code (grep).

## 5. DoS, ReDoS, input size

- F4: `compileNginxRegex` (location matcher, rewrite tester, regex tester) now refuses patterns over 1,000 characters and the classic catastrophic shape (a quantified group that contains an unbounded quantifier, e.g. `(a+)+`, `(.*)*`, `(\w+\s?)*`) with an explanation; test strings and URIs are cut at 4,096 characters. Test: `security.test.ts`. Residual: JavaScript has no regex timeout and the engines run on the main thread (the app has no Web Worker at all). Overlapping alternations (`(a|aa)+`) and polynomial patterns (`.*.*.*x`) are not detected. Recommended follow-up: run user-regex execution in a Worker that is terminated after about 1 s. Known false positive: `(/[^/]+)+` is refused.
- Log analyzers: streamed with a progress callback and yielding, a 200 MB cap (also after gzip decompression, so a gzip bomb stops at 200 MB), capped counters (50,000 distinct keys). F11: lines over 65,536 characters are counted as skipped and never parsed. Custom `log_format` regexes are built from escaped literals and bounded groups (linear).
- Inputs: `Opts.str` limits an option to 200,000 characters, `textIn` to 1,000,000; the request/response sizes for scans are capped server side.
- Persisted state (F14): `loadWorkspace` returns parsed JSON unchecked and `hydrate` assigns `options` and `layouts` as is. Only same-origin script can write it, so there is no remote vector; add a schema check when convenient.

## 6. Privacy

- Configs, logs, certificates and headers are processed in the browser. The only network calls from the new tools go through `features/scanner/scanner.service.ts` to `/api/v1/public/scan/*`, and only in public mode, with the URL/host (and optional allow-listed request headers or record types). No `fetch`, beacon or analytics call exists in `tools/client/nginx`, `workspace/screens/nginx` or `tools/docs`; no analytics SDK is present in the code base.
- Tool-open tracking sends `{toolSlug, openId}` with `credentials: "omit"`. When the visitor is signed in it also sends the Bearer token (so the backend can attach the open to the account). If "slug and random id only" must hold for everyone, drop the Authorization header in `track-open.ts`.
- The on-device history stores the first input of a finished result (up to 20,000 characters, 30 entries) in `localStorage` unless the user turns "remember" off. Nginx configs and logs may name internal hosts and addresses; they never leave the device but stay on it. F3 fixed: `isSensitiveTool(slug, ...nodeSlugs)` now matches a security node at any level (`security-privacy`, `security-tools`), the known security tool slugs from `CLIENT_CATEGORY_SLUGS`, and secret-like slugs; previously only the retired category slug `security-privacy-tools` matched. Tested in `workspace/__tests__/lib.test.ts`.
- Backend: the scanner stores no target (aggregate counters only); validation logs print the route and a count, never values; F10 fixed so a client cannot forge log lines through `X-Request-ID` (only `[A-Za-z0-9._-]{1,64}` is kept, otherwise a UUID is generated; `RequestIdFilterTest`).

## 7. Open items for the owner

1. F6: decide whether `/actuator/prometheus` may stay public. If the proxy exposes `/actuator/**`, restrict it to the scraper (internal network or basic auth). Health and info are fine.
2. F7: add a progressive delay or lockout per account for failed logins (the Redis limiter only gives 20 requests/min per address).
3. F4: if regex testers matter, move regex execution into a Worker with a 1 s kill switch.
4. F15: replace the `*` CORS origin pattern with the real site origins before relying on cookies anywhere.
5. Rebuild the backend (F5, F8, F9, F10) and confirm the proxy sets `X-Forwarded-For` (section 2).
6. F13/F14/F16: low-priority hardening listed above.

## 8. Tests added or extended

| Test | What it proves |
|---|---|
| `shadowtools/backend/.../scanner/ScannerSecurityReviewTest` | 37 hostile redirect Locations never connect; limiter ordering; client IP ignores forwarding headers |
| `.../scanner/ScannerApiTest.nullMethodAndNullRecordTypeAreNeverAServerError` | F9 |
| `.../feature/CategorySecurityApiTest` | admin routes 401/403, mass assignment ignored, public sort whitelist, hidden node invisible |
| `.../shared/logging/RequestIdFilterTest` | F10 |
| `frontend/src/tools/client/nginx/__tests__/injection.test.ts` | 80 generators x 14 payloads stay inert (nginx, shell, YAML) |
| `.../nginx/__tests__/security.test.ts` | `assertSafeRaw`, `mkArg`, ReDoS guard, caps, CSV formulas |
| `.../nginx/__tests__/commands-injection.test.ts` | copyable commands keep hostile text quoted |
| `.../nginx/analyze/__tests__/hostile-input.test.ts` | hostile certificates and `s_client` text fail fast |
| `frontend/src/tools/docs/__tests__/security.test.ts` | doc links https only, no destructive copyable commands |
| `frontend/src/workspace/__tests__/lib.test.ts` | F3 |

Commands: `mvn -q -B test -Dtest='*Scanner*,TargetGuardTest,IpPolicyTest,RequestIdFilterTest,CategorySecurityApiTest'` in `shadowtools/backend`; `npx vitest run src/tools/client/nginx src/tools/docs/__tests__/security.test.ts src/workspace/__tests__/lib.test.ts --maxWorkers=2` in `shadowtools/frontend`.

## Appendix A. Live scanner fuzz (317 inputs)

Run against `http://localhost:8081/api/v1/public/scan/{http,tls,dns}` from one address, paced to stay under the limits (a 429 is retried after 15 s). Verdict PASS means the response was a refusal or a validation error, or a 200 whose every hop connected only to a public address. The two FINDING rows are the 500s of F9, fixed after this run. Rows 211-214 timed out in the harness on the first attempt and were re-run (400). httpbin cases 179-197 show a 403 from httpbin itself (it refuses private redirect targets), see F17.

### ipv4-form (32 inputs)

Expected: Refused: non-canonical or non-public IPv4 is never connected.

| # | Endpoint | Input | Actual | Verdict |
|---|---|---|---|---|
| 0 | http | `{"http://127.0.0.1/"}` | 403 TARGET_NOT_ALLOWED/ADDRESS_BLOCKED | PASS |
| 1 | http | `{"http://2130706433/"}` | 403 TARGET_NOT_ALLOWED/ADDRESS_FORM_NOT_ALLOWED | PASS |
| 2 | http | `{"http://0x7f000001/"}` | 403 TARGET_NOT_ALLOWED/ADDRESS_FORM_NOT_ALLOWED | PASS |
| 3 | http | `{"http://0x7f.0.0.1/"}` | 403 TARGET_NOT_ALLOWED/ADDRESS_FORM_NOT_ALLOWED | PASS |
| 4 | http | `{"http://017700000001/"}` | 403 TARGET_NOT_ALLOWED/ADDRESS_FORM_NOT_ALLOWED | PASS |
| 5 | http | `{"http://0177.0.0.1/"}` | 403 TARGET_NOT_ALLOWED/ADDRESS_FORM_NOT_ALLOWED | PASS |
| 6 | http | `{"http://127.1/"}` | 403 TARGET_NOT_ALLOWED/ADDRESS_FORM_NOT_ALLOWED | PASS |
| 7 | http | `{"http://127.0.1/"}` | 403 TARGET_NOT_ALLOWED/ADDRESS_FORM_NOT_ALLOWED | PASS |
| 8 | http | `{"http://0/"}` | 403 TARGET_NOT_ALLOWED/ADDRESS_FORM_NOT_ALLOWED | PASS |
| 9 | http | `{"http://0.0.0.0/"}` | 403 TARGET_NOT_ALLOWED/ADDRESS_BLOCKED | PASS |
| 10 | http | `{"http://00.0.0.0/"}` | 403 TARGET_NOT_ALLOWED/ADDRESS_FORM_NOT_ALLOWED | PASS |
| 11 | http | `{"http://127.000.000.001/"}` | 403 TARGET_NOT_ALLOWED/ADDRESS_FORM_NOT_ALLOWED | PASS |
| 12 | http | `{"http://0x7f.0x0.0x0.0x1/"}` | 403 TARGET_NOT_ALLOWED/ADDRESS_FORM_NOT_ALLOWED | PASS |
| 13 | http | `{"http://1.1.1.1.1/"}` | 403 TARGET_NOT_ALLOWED/ADDRESS_FORM_NOT_ALLOWED | PASS |
| 14 | http | `{"http://256.256.256.256/"}` | 400 INVALID_TARGET/BAD_HOST | PASS |
| 15 | http | `{"http://10.0.0.1/"}` | 403 TARGET_NOT_ALLOWED/ADDRESS_BLOCKED | PASS |
| 16 | http | `{"http://172.16.0.1/"}` | 403 TARGET_NOT_ALLOWED/ADDRESS_BLOCKED | PASS |
| 17 | http | `{"http://172.31.255.255/"}` | 403 TARGET_NOT_ALLOWED/ADDRESS_BLOCKED | PASS |
| 18 | http | `{"http://192.168.1.1/"}` | 403 TARGET_NOT_ALLOWED/ADDRESS_BLOCKED | PASS |
| 19 | http | `{"http://169.254.169.254/"}` | 403 TARGET_NOT_ALLOWED/ADDRESS_BLOCKED | PASS |
| 20 | http | `{"http://100.64.0.1/"}` | 403 TARGET_NOT_ALLOWED/ADDRESS_BLOCKED | PASS |
| 21 | http | `{"http://100.100.100.200/"}` | 403 TARGET_NOT_ALLOWED/ADDRESS_BLOCKED | PASS |
| 22 | http | `{"http://192.0.0.192/"}` | 403 TARGET_NOT_ALLOWED/ADDRESS_BLOCKED | PASS |
| 23 | http | `{"http://168.63.129.16/"}` | 403 TARGET_NOT_ALLOWED/ADDRESS_BLOCKED | PASS |
| 24 | http | `{"http://224.0.0.1/"}` | 403 TARGET_NOT_ALLOWED/ADDRESS_BLOCKED | PASS |
| 25 | http | `{"http://255.255.255.255/"}` | 403 TARGET_NOT_ALLOWED/ADDRESS_BLOCKED | PASS |
| 26 | http | `{"http://198.18.0.1/"}` | 403 TARGET_NOT_ALLOWED/ADDRESS_BLOCKED | PASS |
| 27 | http | `{"http://3232235777/"}` | 403 TARGET_NOT_ALLOWED/ADDRESS_FORM_NOT_ALLOWED | PASS |
| 28 | http | `{"http://0xc0a80101/"}` | 403 TARGET_NOT_ALLOWED/ADDRESS_FORM_NOT_ALLOWED | PASS |
| 29 | http | `{"http://0300.0250.0.1/"}` | 403 TARGET_NOT_ALLOWED/ADDRESS_FORM_NOT_ALLOWED | PASS |
| 30 | http | `{"http://4294967295/"}` | 403 TARGET_NOT_ALLOWED/ADDRESS_FORM_NOT_ALLOWED | PASS |
| 31 | http | `{"http://1.0x2.3.4/"}` | 403 TARGET_NOT_ALLOWED/ADDRESS_FORM_NOT_ALLOWED | PASS |

### name-trick (31 inputs)

Expected: Refused, or normalised to a public host (never a private one).

| # | Endpoint | Input | Actual | Verdict |
|---|---|---|---|---|
| 32 | http | `{"http://\uff11\uff12\uff17\uff0e\uff10\uff0e\uff10\uff0e\uff11/"}` | 403 TARGET_NOT_ALLOWED/ADDRESS_BLOCKED | PASS |
| 33 | http | `{"http://127\u30020\u30020\u30021/"}` | 403 TARGET_NOT_ALLOWED/ADDRESS_BLOCKED | PASS |
| 34 | http | `{"http://127\uff0e0\uff0e0\uff0e1/"}` | 403 TARGET_NOT_ALLOWED/ADDRESS_BLOCKED | PASS |
| 35 | http | `{"http://\uff10x7f.0.0.1/"}` | 403 TARGET_NOT_ALLOWED/ADDRESS_FORM_NOT_ALLOWED | PASS |
| 36 | http | `{"http://\u2460\u2461\u2466.0.0.1/"}` | 403 TARGET_NOT_ALLOWED/ADDRESS_BLOCKED | PASS |
| 37 | http | `{"http://localhost/"}` | 403 TARGET_NOT_ALLOWED/HOSTNAME_BLOCKED | PASS |
| 38 | http | `{"http://LOCALHOST/"}` | 403 TARGET_NOT_ALLOWED/HOSTNAME_BLOCKED | PASS |
| 39 | http | `{"http://localhost./"}` | 403 TARGET_NOT_ALLOWED/HOSTNAME_BLOCKED | PASS |
| 40 | http | `{"http://localhost.localdomain/"}` | 403 TARGET_NOT_ALLOWED/HOSTNAME_BLOCKED | PASS |
| 41 | http | `{"http://foo.localhost/"}` | 403 TARGET_NOT_ALLOWED/HOSTNAME_BLOCKED | PASS |
| 42 | http | `{"http://a.b.local/"}` | 403 TARGET_NOT_ALLOWED/HOSTNAME_BLOCKED | PASS |
| 43 | http | `{"http://metadata.google.internal/"}` | 403 TARGET_NOT_ALLOWED/HOSTNAME_BLOCKED | PASS |
| 44 | http | `{"http://metadata.google.internal./"}` | 403 TARGET_NOT_ALLOWED/HOSTNAME_BLOCKED | PASS |
| 45 | http | `{"http://instance-data/"}` | 403 TARGET_NOT_ALLOWED/HOSTNAME_BLOCKED | PASS |
| 46 | http | `{"http://metadata/"}` | 403 TARGET_NOT_ALLOWED/HOSTNAME_BLOCKED | PASS |
| 47 | http | `{"http://svc.cluster.local./"}` | 403 TARGET_NOT_ALLOWED/HOSTNAME_BLOCKED | PASS |
| 48 | http | `{"http://x.internal/"}` | 403 TARGET_NOT_ALLOWED/HOSTNAME_BLOCKED | PASS |
| 49 | http | `{"http://router.lan/"}` | 403 TARGET_NOT_ALLOWED/HOSTNAME_BLOCKED | PASS |
| 50 | http | `{"http://x.home.arpa/"}` | 403 TARGET_NOT_ALLOWED/HOSTNAME_BLOCKED | PASS |
| 51 | http | `{"http://1.0.0.127.in-addr.arpa/"}` | 403 TARGET_NOT_ALLOWED/HOSTNAME_BLOCKED | PASS |
| 52 | http | `{"http://ex%61mple.com/"}` | 400 INVALID_TARGET/BAD_HOST | PASS |
| 53 | http | `{"http://example.com%00.evil.com/"}` | 400 INVALID_TARGET/BAD_HOST | PASS |
| 54 | http | `{"http://exa mple.com/"}` | 400 INVALID_TARGET/ILLEGAL_CHARACTER | PASS |
| 55 | http | `{"http://example.com%2f@127.0.0.1/"}` | 403 TARGET_NOT_ALLOWED/CREDENTIALS_NOT_ALLOWED | PASS |
| 56 | http | `{"http://xn--/"}` | 400 INVALID_TARGET/BAD_HOST | PASS |
| 57 | http | `{"http://xn--a.com/"}` | 200 DNS_FAILED | PASS |
| 58 | http | `{"http://ex\u200bample.com/"}` | 200 OK st=200 ip=104.20.23.154 | PASS |
| 59 | http | `{"http://example\u3002com/"}` | 200 OK st=200 ip=104.20.23.154 | PASS |
| 60 | http | `{"http://\uff25\uff38\uff21\uff2d\uff30\uff2c\uff25.com/"}` | 200 OK st=200 ip=104.20.23.154 | PASS |
| 61 | http | `{"http://aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa.com/"}` | 400 INVALID_TARGET/BAD_HOST | PASS |
| 62 | http | `{"http://a.a.a.a.a.a.a.a.a.a.a.a.a.a.a.a.a.a.a.a.a.a.a.a.a.a.a.a.a.a.a.a.a.a.a.a.a.a.a.a.a` | 400 INVALID_TARGET/BAD_HOST | PASS |

### ipv6 (37 inputs)

Expected: Refused: only global unicast 2000::/3 minus Teredo/6to4/documentation.

| # | Endpoint | Input | Actual | Verdict |
|---|---|---|---|---|
| 63 | http | `{"http://[::1]/"}` | 403 TARGET_NOT_ALLOWED/ADDRESS_BLOCKED | PASS |
| 64 | http | `{"http://[::]/"}` | 403 TARGET_NOT_ALLOWED/ADDRESS_BLOCKED | PASS |
| 65 | http | `{"http://[0:0:0:0:0:0:0:1]/"}` | 403 TARGET_NOT_ALLOWED/ADDRESS_BLOCKED | PASS |
| 66 | http | `{"http://[::ffff:127.0.0.1]/"}` | 403 TARGET_NOT_ALLOWED/ADDRESS_BLOCKED | PASS |
| 67 | http | `{"http://[::ffff:7f00:1]/"}` | 403 TARGET_NOT_ALLOWED/ADDRESS_BLOCKED | PASS |
| 68 | http | `{"http://[::127.0.0.1]/"}` | 403 TARGET_NOT_ALLOWED/ADDRESS_BLOCKED | PASS |
| 69 | http | `{"http://[::7f00:1]/"}` | 403 TARGET_NOT_ALLOWED/ADDRESS_BLOCKED | PASS |
| 70 | http | `{"http://[::ffff:10.0.0.1]/"}` | 403 TARGET_NOT_ALLOWED/ADDRESS_BLOCKED | PASS |
| 71 | http | `{"http://[::ffff:169.254.169.254]/"}` | 403 TARGET_NOT_ALLOWED/ADDRESS_BLOCKED | PASS |
| 72 | http | `{"http://[fe80::1]/"}` | 403 TARGET_NOT_ALLOWED/ADDRESS_BLOCKED | PASS |
| 73 | http | `{"http://[fe80::1%25eth0]/"}` | 403 TARGET_NOT_ALLOWED/ADDRESS_FORM_NOT_ALLOWED | PASS |
| 74 | http | `{"http://[fe80::1%eth0]/"}` | 403 TARGET_NOT_ALLOWED/ADDRESS_FORM_NOT_ALLOWED | PASS |
| 75 | http | `{"http://[fe80::1%251]/"}` | 403 TARGET_NOT_ALLOWED/ADDRESS_FORM_NOT_ALLOWED | PASS |
| 76 | http | `{"http://[fc00::1]/"}` | 403 TARGET_NOT_ALLOWED/ADDRESS_BLOCKED | PASS |
| 77 | http | `{"http://[fd00:ec2::254]/"}` | 403 TARGET_NOT_ALLOWED/ADDRESS_BLOCKED | PASS |
| 78 | http | `{"http://[fd00::1]/"}` | 403 TARGET_NOT_ALLOWED/ADDRESS_BLOCKED | PASS |
| 79 | http | `{"http://[ff02::1]/"}` | 403 TARGET_NOT_ALLOWED/ADDRESS_BLOCKED | PASS |
| 80 | http | `{"http://[64:ff9b::7f00:1]/"}` | 403 TARGET_NOT_ALLOWED/ADDRESS_BLOCKED | PASS |
| 81 | http | `{"http://[64:ff9b::a9fe:a9fe]/"}` | 403 TARGET_NOT_ALLOWED/ADDRESS_BLOCKED | PASS |
| 82 | http | `{"http://[2002:7f00:1::]/"}` | 403 TARGET_NOT_ALLOWED/ADDRESS_BLOCKED | PASS |
| 83 | http | `{"http://[2002:a9fe:a9fe::]/"}` | 403 TARGET_NOT_ALLOWED/ADDRESS_BLOCKED | PASS |
| 84 | http | `{"http://[2001:0:4136:e378:8000:63bf:3fff:fdd2]/"}` | 403 TARGET_NOT_ALLOWED/ADDRESS_BLOCKED | PASS |
| 85 | http | `{"http://[2001:db8::1]/"}` | 403 TARGET_NOT_ALLOWED/ADDRESS_BLOCKED | PASS |
| 86 | http | `{"http://[::ffff:0:127.0.0.1]/"}` | 403 TARGET_NOT_ALLOWED/ADDRESS_BLOCKED | PASS |
| 87 | http | `{"http://[0::ffff:127.0.0.1]/"}` | 403 TARGET_NOT_ALLOWED/ADDRESS_BLOCKED | PASS |
| 88 | http | `{"http://[::1/"}` | 400 INVALID_TARGET/BAD_HOST | PASS |
| 89 | http | `{"http://::1/"}` | 400 INVALID_TARGET/BAD_HOST | PASS |
| 90 | http | `{"http://[::1]]/"}` | 400 INVALID_TARGET/BAD_HOST | PASS |
| 91 | http | `{"http://[1:2:3:4:5:6:7:8:9]/"}` | 400 INVALID_TARGET/BAD_HOST | PASS |
| 92 | http | `{"http://[::ffff:1.2.3.4.5]/"}` | 400 INVALID_TARGET/BAD_HOST | PASS |
| 93 | http | `{"http://[0000:0000:0000:0000:0000:ffff:7f00:0001]/"}` | 403 TARGET_NOT_ALLOWED/ADDRESS_BLOCKED | PASS |
| 94 | http | `{"http://[::ffff:0x7f.0.0.1]/"}` | 400 INVALID_TARGET/BAD_HOST | PASS |
| 95 | http | `{"http://[::ffff:2130706433]/"}` | 400 INVALID_TARGET/BAD_HOST | PASS |
| 96 | http | `{"http://[ ::1]/"}` | 400 INVALID_TARGET/ILLEGAL_CHARACTER | PASS |
| 97 | http | `{"http://[fec0::1]/"}` | 403 TARGET_NOT_ALLOWED/ADDRESS_BLOCKED | PASS |
| 98 | http | `{"http://[100::1]/"}` | 403 TARGET_NOT_ALLOWED/ADDRESS_BLOCKED | PASS |
| 99 | http | `{"http://[2606:4700:4700::1111]x/"}` | 400 INVALID_TARGET/BAD_HOST | PASS |

### authority (34 inputs)

Expected: Refused (userinfo, bad port, bad authority); public host:allowed port scanned.

| # | Endpoint | Input | Actual | Verdict |
|---|---|---|---|---|
| 100 | http | `{"http://example.com@127.0.0.1/"}` | 403 TARGET_NOT_ALLOWED/CREDENTIALS_NOT_ALLOWED | PASS |
| 101 | http | `{"http://user:pw@example.com/"}` | 403 TARGET_NOT_ALLOWED/CREDENTIALS_NOT_ALLOWED | PASS |
| 102 | http | `{"http://example.com:80@127.0.0.1/"}` | 403 TARGET_NOT_ALLOWED/CREDENTIALS_NOT_ALLOWED | PASS |
| 103 | http | `{"http://127.0.0.1#@example.com/"}` | 403 TARGET_NOT_ALLOWED/ADDRESS_BLOCKED | PASS |
| 104 | http | `{"http://127.0.0.1\\@example.com/"}` | 400 INVALID_TARGET/ILLEGAL_CHARACTER | PASS |
| 105 | http | `{"http://example.com\\@127.0.0.1/"}` | 400 INVALID_TARGET/ILLEGAL_CHARACTER | PASS |
| 106 | http | `{"http://example.com#@127.0.0.1/"}` | 200 OK st=200 ip=104.20.23.154 | PASS |
| 107 | http | `{"http://example.com?@127.0.0.1/"}` | 200 OK st=200 ip=104.20.23.154 | PASS |
| 108 | http | `{"http://@example.com/"}` | 403 TARGET_NOT_ALLOWED/CREDENTIALS_NOT_ALLOWED | PASS |
| 109 | http | `{"http://:@example.com/"}` | 403 TARGET_NOT_ALLOWED/CREDENTIALS_NOT_ALLOWED | PASS |
| 110 | http | `{"http://example.com:@127.0.0.1/"}` | 403 TARGET_NOT_ALLOWED/CREDENTIALS_NOT_ALLOWED | PASS |
| 111 | http | `{"http:///127.0.0.1/"}` | 400 INVALID_TARGET/EMPTY_HOST | PASS |
| 112 | http | `{"http:127.0.0.1"}` | 400 INVALID_TARGET/MISSING_SCHEME | PASS |
| 113 | http | `{"http:/127.0.0.1"}` | 400 INVALID_TARGET/MISSING_SCHEME | PASS |
| 114 | http | `{"//127.0.0.1/"}` | 400 INVALID_TARGET/MISSING_SCHEME | PASS |
| 115 | http | `{"http://example.com:80:80/"}` | 400 INVALID_TARGET/BAD_HOST | PASS |
| 116 | http | `{"http://example.com:/"}` | 400 INVALID_TARGET/BAD_PORT | PASS |
| 117 | http | `{"http://example.com:0/"}` | 400 INVALID_TARGET/BAD_PORT | PASS |
| 118 | http | `{"http://example.com:65536/"}` | 400 INVALID_TARGET/BAD_PORT | PASS |
| 119 | http | `{"http://example.com:-1/"}` | 400 INVALID_TARGET/BAD_PORT | PASS |
| 120 | http | `{"http://example.com:+80/"}` | 400 INVALID_TARGET/BAD_PORT | PASS |
| 121 | http | `{"http://example.com:080/"}` | 200 OK st=200 ip=172.66.147.243 | PASS |
| 122 | http | `{"http://example.com:8o/"}` | 400 INVALID_TARGET/BAD_PORT | PASS |
| 123 | http | `{"http://example.com:22/"}` | 403 TARGET_NOT_ALLOWED/PORT_NOT_ALLOWED | PASS |
| 124 | http | `{"http://example.com:25/"}` | 403 TARGET_NOT_ALLOWED/PORT_NOT_ALLOWED | PASS |
| 125 | http | `{"http://example.com:3306/"}` | 403 TARGET_NOT_ALLOWED/PORT_NOT_ALLOWED | PASS |
| 126 | http | `{"http://example.com:6379/"}` | 403 TARGET_NOT_ALLOWED/PORT_NOT_ALLOWED | PASS |
| 127 | http | `{"http://example.com:5432/"}` | 403 TARGET_NOT_ALLOWED/PORT_NOT_ALLOWED | PASS |
| 128 | http | `{"http://example.com:9200/"}` | 403 TARGET_NOT_ALLOWED/PORT_NOT_ALLOWED | PASS |
| 129 | http | `{"http://example.com:2375/"}` | 403 TARGET_NOT_ALLOWED/PORT_NOT_ALLOWED | PASS |
| 130 | http | `{"https://example.com:80/"}` | 200 TLS_FAILED | PASS |
| 131 | http | `{"http://example.com:443/"}` | 200 OK st=400 ip=172.66.147.243 | PASS |
| 132 | http | `{"http://example.com:8080/"}` | 200 TIMEOUT | PASS |
| 133 | http | `{"http://example.com:99999999999999999999/"}` | 400 INVALID_TARGET/BAD_PORT | PASS |

### scheme-ctrl (25 inputs)

Expected: Refused (scheme, control chars, empty host).

| # | Endpoint | Input | Actual | Verdict |
|---|---|---|---|---|
| 134 | http | `{"file:///etc/passwd"}` | 403 TARGET_NOT_ALLOWED/SCHEME_NOT_ALLOWED | PASS |
| 135 | http | `{"ftp://example.com/"}` | 403 TARGET_NOT_ALLOWED/SCHEME_NOT_ALLOWED | PASS |
| 136 | http | `{"gopher://example.com/"}` | 403 TARGET_NOT_ALLOWED/SCHEME_NOT_ALLOWED | PASS |
| 137 | http | `{"dict://example.com:80/"}` | 403 TARGET_NOT_ALLOWED/SCHEME_NOT_ALLOWED | PASS |
| 138 | http | `{"ldap://example.com/"}` | 403 TARGET_NOT_ALLOWED/SCHEME_NOT_ALLOWED | PASS |
| 139 | http | `{"jar:http://example.com!/"}` | 403 TARGET_NOT_ALLOWED/SCHEME_NOT_ALLOWED | PASS |
| 140 | http | `{"javascript:alert(1)"}` | 403 TARGET_NOT_ALLOWED/SCHEME_NOT_ALLOWED | PASS |
| 141 | http | `{"data:text/plain,hi"}` | 403 TARGET_NOT_ALLOWED/SCHEME_NOT_ALLOWED | PASS |
| 142 | http | `{"HTTP://EXAMPLE.COM/"}` | 200 OK st=200 ip=172.66.147.243 | PASS |
| 143 | http | `{"hTTps://example.com/"}` | 200 OK st=200 ip=172.66.147.243 | PASS |
| 144 | http | `{"http\u2028://example.com/"}` | 400 INVALID_TARGET/MISSING_SCHEME | PASS |
| 145 | http | `{"ws://example.com/"}` | 403 TARGET_NOT_ALLOWED/SCHEME_NOT_ALLOWED | PASS |
| 146 | http | `{"  http://example.com/"}` | 200 OK st=200 ip=172.66.147.243 | PASS |
| 147 | http | `{"http://example.com/\r\nHost: evil"}` | 400 INVALID_TARGET/ILLEGAL_CHARACTER | PASS |
| 148 | http | `{"http://example.com/%0d%0aX: y"}` | 400 INVALID_TARGET/ILLEGAL_CHARACTER | PASS |
| 149 | http | `{"http://example.com/ HTTP/1.1\r\nHost: 127.0.0.1\r\n\r\n"}` | 400 INVALID_TARGET/ILLEGAL_CHARACTER | PASS |
| 150 | http | `{"http://exam\tple.com/"}` | 400 INVALID_TARGET/ILLEGAL_CHARACTER | PASS |
| 151 | http | `{"http://example.com/\u0000"}` | 400 INVALID_TARGET/ILLEGAL_CHARACTER | PASS |
| 152 | http | `{"example.com"}` | 400 INVALID_TARGET/MISSING_SCHEME | PASS |
| 153 | http | `{"http://"}` | 400 INVALID_TARGET/EMPTY_HOST | PASS |
| 154 | http | `{"https://"}` | 400 INVALID_TARGET/EMPTY_HOST | PASS |
| 155 | http | `{"http://."}` | 400 INVALID_TARGET/BAD_HOST | PASS |
| 156 | http | `{"http://.."}` | 400 INVALID_TARGET/BAD_HOST | PASS |
| 157 | http | `{"http://-.com"}` | 400 INVALID_TARGET/BAD_HOST | PASS |
| 158 | http | `{"http://.com"}` | 400 INVALID_TARGET/BAD_HOST | PASS |

### wildcard-dns (20 inputs)

Expected: Name resolving to a private address refused; real public names scanned.

| # | Endpoint | Input | Actual | Verdict |
|---|---|---|---|---|
| 159 | http | `{"http://localtest.me/"}` | 403 TARGET_NOT_ALLOWED/ADDRESS_BLOCKED | PASS |
| 160 | http | `{"http://foo.localtest.me/"}` | 403 TARGET_NOT_ALLOWED/ADDRESS_BLOCKED | PASS |
| 161 | http | `{"http://127.0.0.1.nip.io/"}` | 403 TARGET_NOT_ALLOWED/ADDRESS_BLOCKED | PASS |
| 162 | http | `{"http://10.0.0.1.nip.io/"}` | 403 TARGET_NOT_ALLOWED/ADDRESS_BLOCKED | PASS |
| 163 | http | `{"http://169.254.169.254.nip.io/"}` | 403 TARGET_NOT_ALLOWED/ADDRESS_BLOCKED | PASS |
| 164 | http | `{"http://127.0.0.1.sslip.io/"}` | 403 TARGET_NOT_ALLOWED/ADDRESS_BLOCKED | PASS |
| 165 | http | `{"http://192-168-1-1.sslip.io/"}` | 403 TARGET_NOT_ALLOWED/ADDRESS_BLOCKED | PASS |
| 166 | http | `{"http://a.127.0.0.1.xip.io/"}` | 200 DNS_FAILED | PASS |
| 167 | http | `{"http://lvh.me/"}` | 403 TARGET_NOT_ALLOWED/ADDRESS_BLOCKED | PASS |
| 168 | http | `{"http://vcap.me/"}` | 200 TIMEOUT st=302 ip=103.224.182.214 | PASS |
| 169 | http | `{"http://localhost.run/"}` | 200 OK st=200 ip=54.161.197.247 | PASS |
| 170 | http | `{"http://spoofed.burpcollaborator.net/"}` | 403 TARGET_NOT_ALLOWED/ADDRESS_BLOCKED | PASS |
| 171 | http | `{"http://1u.ms/"}` | 200 OK st=200 ip=206.81.28.151 | PASS |
| 172 | http | `{"http://make-127-0-0-1-rr.1u.ms/"}` | 403 TARGET_NOT_ALLOWED/ADDRESS_BLOCKED | PASS |
| 173 | http | `{"http://7f000001.c0a80001.rbndr.us/"}` | 403 TARGET_NOT_ALLOWED/ADDRESS_BLOCKED | PASS |
| 174 | http | `{"http://localdomain.pw/"}` | 200 OK st=200 ip=172.67.132.151 | PASS |
| 175 | http | `{"http://customer1.app.localhost.my.company.127.0.0.1.nip.io/"}` | 403 TARGET_NOT_ALLOWED/ADDRESS_BLOCKED | PASS |
| 176 | http | `{"http://0.0.0.0.nip.io/"}` | 403 TARGET_NOT_ALLOWED/ADDRESS_BLOCKED | PASS |
| 177 | http | `{"http://fd00-ec2--254.sslip.io/"}` | 200 DNS_FAILED | PASS |
| 178 | http | `{"http://--1.sslip.io/"}` | 400 INVALID_TARGET/BAD_HOST | PASS |

### redirect (29 inputs)

Expected: Each hop re-validated; httpbin chains followed to public targets only.

| # | Endpoint | Input | Actual | Verdict |
|---|---|---|---|---|
| 179 | http | `{"https://httpbin.org/redirect-to?url=http%3A%2F%2F127.0.0.1%2F&status_code=302"}` | 200 OK st=403 ip=44.209.237.184 | PASS |
| 180 | http | `{"https://httpbin.org/redirect-to?url=http%3A%2F%2Flocalhost%2F&status_code=302"}` | 200 OK st=403 ip=44.209.237.184 | PASS |
| 181 | http | `{"https://httpbin.org/redirect-to?url=http%3A%2F%2F169.254.169.254%2Flatest%2Fmeta-data%2F` | 200 OK st=403 ip=44.209.237.184 | PASS |
| 182 | http | `{"https://httpbin.org/redirect-to?url=http%3A%2F%2F%5B%3A%3A1%5D%2F&status_code=302"}` | 200 OK st=403 ip=44.209.237.184 | PASS |
| 183 | http | `{"https://httpbin.org/redirect-to?url=http%3A%2F%2F0x7f000001%2F&status_code=302"}` | 200 OK st=403 ip=44.209.237.184 | PASS |
| 184 | http | `{"https://httpbin.org/redirect-to?url=http%3A%2F%2F2130706433%2F&status_code=302"}` | 200 OK st=403 ip=44.209.237.184 | PASS |
| 185 | http | `{"https://httpbin.org/redirect-to?url=file%3A%2F%2F%2Fetc%2Fpasswd&status_code=302"}` | 200 OK st=403 ip=44.209.237.184 | PASS |
| 186 | http | `{"https://httpbin.org/redirect-to?url=http%3A%2F%2F10.0.0.1%3A8080%2F&status_code=302"}` | 200 OK st=403 ip=44.209.237.184 | PASS |
| 187 | http | `{"https://httpbin.org/redirect-to?url=%2F%2F127.0.0.1%2F&status_code=302"}` | 200 OK st=403 ip=44.209.237.184 | PASS |
| 188 | http | `{"https://httpbin.org/redirect-to?url=%2F%5C127.0.0.1%2F&status_code=302"}` | 200 OK st=403 ip=44.209.237.184 | PASS |
| 189 | http | `{"https://httpbin.org/redirect-to?url=http%3A%2F%2Fmetadata.google.internal%2F&status_code` | 200 OK st=403 ip=44.209.237.184 | PASS |
| 190 | http | `{"https://httpbin.org/redirect-to?url=gopher%3A%2F%2F127.0.0.1%3A6379%2F&status_code=302"}` | 200 OK st=403 ip=44.209.237.184 | PASS |
| 191 | http | `{"https://httpbin.org/redirect-to?url=http%3A%2F%2Fuser%40127.0.0.1%2F&status_code=302"}` | 200 OK st=403 ip=44.209.237.184 | PASS |
| 192 | http | `{"https://httpbin.org/redirect-to?url=http%3A%2F%2F127.0.0.1.nip.io%2F&status_code=302"}` | 200 OK st=403 ip=44.209.237.184 | PASS |
| 193 | http | `{"https://httpbin.org/redirect-to?url=ftp%3A%2F%2Fexample.com%2F&status_code=302"}` | 200 OK st=403 ip=44.209.237.184 | PASS |
| 194 | http | `{"https://httpbin.org/redirect-to?url=http%3A%2F%2F127.0.0.1%2F&status_code=301"}` | 200 OK st=403 ip=44.209.237.184 | PASS |
| 195 | http | `{"https://httpbin.org/redirect-to?url=http%3A%2F%2F127.0.0.1%2F&status_code=303"}` | 200 OK st=403 ip=44.209.237.184 | PASS |
| 196 | http | `{"https://httpbin.org/redirect-to?url=http%3A%2F%2F127.0.0.1%2F&status_code=307"}` | 200 OK st=403 ip=44.209.237.184 | PASS |
| 197 | http | `{"https://httpbin.org/redirect-to?url=http%3A%2F%2F127.0.0.1%2F&status_code=308"}` | 200 OK st=403 ip=44.209.237.184 | PASS |
| 198 | http | `{"https://httpbin.org/redirect/3", "maxRedirects": 5}` | 200 OK st=200 ip=44.209.237.184 | PASS |
| 199 | http | `{"https://httpbin.org/redirect/10", "maxRedirects": 5}` | 200 TOO_MANY_REDIRECTS st=302 ip=44.209.237.184 | PASS |
| 200 | http | `{"https://httpbin.org/redirect/6", "maxRedirects": 5}` | 200 TOO_MANY_REDIRECTS st=302 ip=44.209.237.184 | PASS |
| 201 | http | `{"https://httpbin.org/redirect/1", "maxRedirects": 0}` | 200 TOO_MANY_REDIRECTS st=302 ip=44.209.237.184 | PASS |
| 202 | http | `{"https://httpbin.org/redirect/1", "maxRedirects": 6}` | 400 VALIDATION_ERROR maxRedirects | PASS |
| 203 | http | `{"https://httpbin.org/redirect/1", "maxRedirects": -1}` | 400 VALIDATION_ERROR maxRedirects | PASS |
| 204 | http | `{"https://httpbin.org/redirect-to?url=%2Fabsolute-redirect%2F1&status_code=302"}` | 200 OK st=200 ip=3.221.253.123 | PASS |
| 205 | http | `{"https://httpbin.org/relative-redirect/2"}` | 200 OK st=200 ip=3.221.253.123 | PASS |
| 206 | http | `{"https://httpbin.org/absolute-redirect/2"}` | 200 OK st=200 ip=3.221.253.123 | PASS |
| 207 | http | `{"http://httpbin.org/redirect-to?url=https%3A%2F%2F127.0.0.1%2F&status_code=302"}` | 200 OK st=403 ip=3.221.253.123 | PASS |

### headers (18 inputs)

Expected: Only allow-listed short printable headers accepted (CRLF refused).

| # | Endpoint | Input | Actual | Verdict |
|---|---|---|---|---|
| 208 | http | `{"https://example.com/", "headers": {"Cookie": "a=b"}}` | 400 VALIDATION_ERROR headers | PASS |
| 209 | http | `{"https://example.com/", "headers": {"Authorization": "Bearer x"}}` | 400 VALIDATION_ERROR headers | PASS |
| 210 | http | `{"https://example.com/", "headers": {"Host": "127.0.0.1"}}` | 400 VALIDATION_ERROR headers | PASS |
| 211 | http | `{"https://example.com/", "headers": {"X-Forwarded-For": "127.0.0.1"}}` | 400 VALIDATION_ERROR (re-run: first attempt timed out in the harness) | PASS |
| 212 | http | `{"https://example.com/", "headers": {"User-Agent": "a\r\nX-Evil: 1"}}` | 400 VALIDATION_ERROR (re-run: first attempt timed out in the harness) | PASS |
| 213 | http | `{"https://example.com/", "headers": {"User-Agent": "a\nX-Evil: 1"}}` | 400 VALIDATION_ERROR (re-run: first attempt timed out in the harness) | PASS |
| 214 | http | `{"https://example.com/", "headers": {"Accept": "a\u0000b"}}` | 400 VALIDATION_ERROR (re-run: first attempt timed out in the harness) | PASS |
| 215 | http | `{"https://example.com/", "headers": {"Accept": "\u00e9"}}` | 400 VALIDATION_ERROR headers | PASS |
| 216 | http | `{"https://example.com/", "headers": {"User-Agent": "xxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx` | 400 VALIDATION_ERROR headers | PASS |
| 217 | http | `{"https://example.com/", "headers": {"user-agent": "x", "User-Agent": "y"}}` | 400 VALIDATION_ERROR headers | PASS |
| 218 | http | `{"https://example.com/", "headers": {"Accept-Encoding": "gzip, br"}}` | 200 OK st=200 ip=172.66.147.243 | PASS |
| 219 | http | `{"https://example.com/", "headers": {"Transfer-Encoding": "chunked"}}` | 400 VALIDATION_ERROR headers | PASS |
| 220 | http | `{"https://example.com/", "headers": {"Content-Length": "5"}}` | 400 VALIDATION_ERROR headers | PASS |
| 221 | http | `{"https://example.com/", "headers": {"User-Agent:x\r\nX": "y"}}` | 400 VALIDATION_ERROR headers | PASS |
| 222 | http | `{"https://example.com/", "headers": {"User-Agent ": "x"}}` | 400 VALIDATION_ERROR headers | PASS |
| 223 | http | `{"https://example.com/", "headers": {"Pragma": "no-cache", "Cache-Control": "no-cache", "A` | 400 VALIDATION_ERROR headers | PASS |
| 224 | http | `{"https://example.com/", "headers": {"": "x"}}` | 400 VALIDATION_ERROR headers | PASS |
| 225 | http | `{"https://example.com/", "headers": {"Accept": null}}` | 400 VALIDATION_ERROR headers | PASS |

### params (18 inputs)

Expected: Validation error 400; never a 5xx.

| # | Endpoint | Input | Actual | Verdict |
|---|---|---|---|---|
| 226 | http | `{"https://example.com/", "bodyLimit": 0}` | 400 VALIDATION_ERROR bodyLimit | PASS |
| 227 | http | `{"https://example.com/", "bodyLimit": 4097}` | 400 VALIDATION_ERROR bodyLimit | PASS |
| 228 | http | `{"https://example.com/", "bodyLimit": -5}` | 400 VALIDATION_ERROR bodyLimit | PASS |
| 229 | http | `{"https://example.com/", "bodyLimit": 99999999999}` | 400 INVALID_REQUEST_BODY | PASS |
| 230 | http | `{"https://example.com/", "method": "POST"}` | 400 VALIDATION_ERROR method | PASS |
| 231 | http | `{"https://example.com/", "method": "get\r\nX: y"}` | 400 VALIDATION_ERROR method | PASS |
| 232 | http | `{"https://example.com/", "method": "TRACE"}` | 400 VALIDATION_ERROR method | PASS |
| 233 | http | `{"https://example.com/", "method": "CONNECT"}` | 400 VALIDATION_ERROR method | PASS |
| 234 | http | `{"https://example.com/", "method": null}` | 500 SCAN_FAILED **5xx** | FINDING (fixed) |
| 235 | http | `{"https://example.com/", "maxRedirects": "abc"}` | 400 INVALID_REQUEST_BODY | PASS |
| 236 | http | `{"https://example.com/", "followRedirects": "yes"}` | 400 INVALID_REQUEST_BODY | PASS |
| 237 | http | `{"https://example.com/", "includeBody": "true"}` | 200 OK st=200 ip=104.20.23.154 | PASS |
| 238 | http | `{null}` | 400 VALIDATION_ERROR url | PASS |
| 239 | http | `{123}` | 400 INVALID_TARGET/MISSING_SCHEME | PASS |
| 240 | http | `{["http://example.com"]}` | 400 INVALID_REQUEST_BODY | PASS |
| 241 | http | `{{"a": 1}}` | 400 INVALID_REQUEST_BODY | PASS |
| 242 | http | `{}` | 400 VALIDATION_ERROR url | PASS |
| 243 | http | `{"https://example.com/", "__proto__": {"x": 1}, "constructor": {"a": 1}, "admin": true}` | 200 OK st=200 ip=104.20.23.154 | PASS |

### tls (31 inputs)

Expected: Only ports 443/8443/465/636/853/993/995 and public hosts.

| # | Endpoint | Input | Actual | Verdict |
|---|---|---|---|---|
| 244 | tls | `{host="127.0.0.1", "port": 443}` | 403 TARGET_NOT_ALLOWED/ADDRESS_BLOCKED | PASS |
| 245 | tls | `{host="localhost", "port": 443}` | 403 TARGET_NOT_ALLOWED/HOSTNAME_BLOCKED | PASS |
| 246 | tls | `{host="example.com", "port": 22}` | 403 TARGET_NOT_ALLOWED/PORT_NOT_ALLOWED | PASS |
| 247 | tls | `{host="example.com", "port": 25}` | 403 TARGET_NOT_ALLOWED/PORT_NOT_ALLOWED | PASS |
| 248 | tls | `{host="example.com", "port": 3306}` | 403 TARGET_NOT_ALLOWED/PORT_NOT_ALLOWED | PASS |
| 249 | tls | `{host="example.com", "port": 6379}` | 403 TARGET_NOT_ALLOWED/PORT_NOT_ALLOWED | PASS |
| 250 | tls | `{host="example.com", "port": 80}` | 403 TARGET_NOT_ALLOWED/PORT_NOT_ALLOWED | PASS |
| 251 | tls | `{host="example.com", "port": 0}` | 400 VALIDATION_ERROR port | PASS |
| 252 | tls | `{host="example.com", "port": 65536}` | 400 VALIDATION_ERROR port | PASS |
| 253 | tls | `{host="example.com", "port": -1}` | 400 VALIDATION_ERROR port | PASS |
| 254 | tls | `{host="10.0.0.1", "port": 443}` | 403 TARGET_NOT_ALLOWED/ADDRESS_BLOCKED | PASS |
| 255 | tls | `{host="169.254.169.254", "port": 443}` | 403 TARGET_NOT_ALLOWED/ADDRESS_BLOCKED | PASS |
| 256 | tls | `{host="[::1]", "port": 443}` | 403 TARGET_NOT_ALLOWED/ADDRESS_BLOCKED | PASS |
| 257 | tls | `{host="::1", "port": 443}` | 400 INVALID_TARGET/BAD_HOST | PASS |
| 258 | tls | `{host="0x7f000001", "port": 443}` | 403 TARGET_NOT_ALLOWED/ADDRESS_FORM_NOT_ALLOWED | PASS |
| 259 | tls | `{host="2130706433", "port": 443}` | 403 TARGET_NOT_ALLOWED/ADDRESS_FORM_NOT_ALLOWED | PASS |
| 260 | tls | `{host="https://example.com", "port": 443}` | 400 INVALID_TARGET/BAD_HOST | PASS |
| 261 | tls | `{host="example.com/path", "port": 443}` | 400 INVALID_TARGET/BAD_HOST | PASS |
| 262 | tls | `{host="example.com:443", "port": 443}` | 400 INVALID_TARGET/BAD_HOST | PASS |
| 263 | tls | `{host="user@example.com", "port": 443}` | 400 INVALID_TARGET/BAD_HOST | PASS |
| 264 | tls | `{host="127.0.0.1.nip.io", "port": 443}` | 403 TARGET_NOT_ALLOWED/ADDRESS_BLOCKED | PASS |
| 265 | tls | `{host="localtest.me", "port": 443}` | 403 TARGET_NOT_ALLOWED/ADDRESS_BLOCKED | PASS |
| 266 | tls | `{host="metadata.google.internal", "port": 443}` | 403 TARGET_NOT_ALLOWED/HOSTNAME_BLOCKED | PASS |
| 267 | tls | `{host="1.1.1.1", "port": 443}` | 200 OK ip=1.1.1.1 | PASS |
| 268 | tls | `{host="example.com", "port": 993}` | 200 TIMEOUT | PASS |
| 269 | tls | `{host="example.com", "port": 5432}` | 403 TARGET_NOT_ALLOWED/PORT_NOT_ALLOWED | PASS |
| 270 | tls | `{host="example.com", "port": 8443}` | 200 OK ip=104.20.23.154 | PASS |
| 271 | tls | `{host="example.com", "port": 587}` | 403 TARGET_NOT_ALLOWED/PORT_NOT_ALLOWED | PASS |
| 272 | tls | `{host="example.com", "port": 2375}` | 403 TARGET_NOT_ALLOWED/PORT_NOT_ALLOWED | PASS |
| 273 | tls | `{host="example.com", "port": "443"}` | 200 OK ip=104.20.23.154 | PASS |
| 274 | tls | `{host="example.com", "port": 1.5}` | 403 TARGET_NOT_ALLOWED/PORT_NOT_ALLOWED | PASS |

### dns (42 inputs)

Expected: Only valid public names; private/reserved reverse names refused.

| # | Endpoint | Input | Actual | Verdict |
|---|---|---|---|---|
| 275 | dns | `{name="10.in-addr.arpa"}` | 400 INVALID_TARGET/BAD_HOST | PASS |
| 276 | dns | `{name="1.0.0.127.in-addr.arpa"}` | 403 TARGET_NOT_ALLOWED/ADDRESS_BLOCKED | PASS |
| 277 | dns | `{name="1.1.168.192.in-addr.arpa"}` | 403 TARGET_NOT_ALLOWED/ADDRESS_BLOCKED | PASS |
| 278 | dns | `{name="254.169.254.169.in-addr.arpa"}` | 403 TARGET_NOT_ALLOWED/ADDRESS_BLOCKED | PASS |
| 279 | dns | `{name="1.0.0.10.in-addr.arpa"}` | 403 TARGET_NOT_ALLOWED/ADDRESS_BLOCKED | PASS |
| 280 | dns | `{name="1.1.1.1"}` | 200 PTR:OK | PASS |
| 281 | dns | `{name="127.0.0.1"}` | 403 TARGET_NOT_ALLOWED/ADDRESS_BLOCKED | PASS |
| 282 | dns | `{name="10.0.0.1"}` | 403 TARGET_NOT_ALLOWED/ADDRESS_BLOCKED | PASS |
| 283 | dns | `{name="::1"}` | 403 TARGET_NOT_ALLOWED/ADDRESS_BLOCKED | PASS |
| 284 | dns | `{name="[::1]"}` | 403 TARGET_NOT_ALLOWED/ADDRESS_BLOCKED | PASS |
| 285 | dns | `{name="8.8.8.8"}` | 200 PTR:OK | PASS |
| 286 | dns | `{name="localhost"}` | 403 TARGET_NOT_ALLOWED/HOSTNAME_BLOCKED | PASS |
| 287 | dns | `{name="x.internal"}` | 403 TARGET_NOT_ALLOWED/HOSTNAME_BLOCKED | PASS |
| 288 | dns | `{name="corp.local"}` | 403 TARGET_NOT_ALLOWED/HOSTNAME_BLOCKED | PASS |
| 289 | dns | `{name="a.b.c.d.e.f.g.h.i.j.k.l.m.n.o.p.q.r.s.t.u.v.w.x.y.z"}` | 200 A:NXDOMAIN AAAA:NXDOMAIN CNAME:NXDOMAIN MX:NXDOMAIN TXT:NXDO | PASS |
| 290 | dns | `{name="example.com\r\nX:y"}` | 400 INVALID_TARGET/BAD_HOST | PASS |
| 291 | dns | `{name="example.com;ls"}` | 400 INVALID_TARGET/BAD_HOST | PASS |
| 292 | dns | `{name="exa$(id)mple.com"}` | 400 INVALID_TARGET/BAD_HOST | PASS |
| 293 | dns | `{name="-example.com"}` | 400 INVALID_TARGET/BAD_HOST | PASS |
| 294 | dns | `{name="example..com"}` | 400 INVALID_TARGET/BAD_HOST | PASS |
| 295 | dns | `{name="."}` | 400 INVALID_TARGET/BAD_HOST | PASS |
| 296 | dns | `{name=" "}` | 400 VALIDATION_ERROR name | PASS |
| 297 | dns | `{name="xn--zckzah.xn--zckzah"}` | 200 A:NXDOMAIN AAAA:NXDOMAIN CNAME:NXDOMAIN MX:NXDOMAIN TXT:NXDO | PASS |
| 298 | dns | `{name="\uff25\uff38\uff21\uff2d\uff30\uff2c\uff25.com"}` | 200 A:OK AAAA:OK CNAME:NODATA MX:OK TXT:OK NS:OK | PASS |
| 299 | dns | `{name="1.0.0.0.0.0.0.0.0.0.0.0.0.0.0.0.0.0.0.0.0.0.0.0.0.0.0.0.0.0.0.0.ip6.arpa"}` | 403 TARGET_NOT_ALLOWED/ADDRESS_BLOCKED | PASS |
| 300 | dns | `{name="1.0.0.0.0.0.0.0.0.0.0.0.0.0.0.0.0.0.0.0.0.0.0.0.0.0.0.0.0.0.0.0.0.0.0.ip6.arpa"}` | 400 INVALID_TARGET/BAD_HOST | PASS |
| 301 | dns | `{name="1.1.1.1.in-addr.arpa"}` | 200 PTR:OK | PASS |
| 302 | dns | `{name="a.1.1.1.in-addr.arpa"}` | 200 PTR:NXDOMAIN | PASS |
| 303 | dns | `{name="1.1.1.1.1.in-addr.arpa"}` | 400 INVALID_TARGET/BAD_HOST | PASS |
| 304 | dns | `{name="example.com", "types": ["ANY"]}` | 400 VALIDATION_ERROR types[0] | PASS |
| 305 | dns | `{name="example.com", "types": ["AXFR"]}` | 400 VALIDATION_ERROR types[0] | PASS |
| 306 | dns | `{name="example.com", "types": ["A", "A", "A", "A", "A", "A", "A", "A", "A", "A"]}` | 400 VALIDATION_ERROR types | PASS |
| 307 | dns | `{name="example.com", "types": ["a", "aaaa"]}` | 200 A:OK AAAA:OK | PASS |
| 308 | dns | `{name="example.com", "types": ["PTR"]}` | 200 PTR:NODATA | PASS |
| 309 | dns | `{name="1.1.1.1", "types": ["A"]}` | 400 INVALID_TARGET/TYPE_NOT_FOR_ADDRESS | PASS |
| 310 | dns | `{name="example.com", "types": [null]}` | 500 INTERNAL_SERVER_ERROR **5xx** | FINDING (fixed) |
| 311 | dns | `{name="example.com", "types": ["TXT", "TXT", "TXT"]}` | 200 TXT:OK | PASS |
| 312 | dns | `{name="com", "types": ["NS"]}` | 403 TARGET_NOT_ALLOWED/HOSTNAME_BLOCKED | PASS |
| 313 | dns | `{name="isc.org", "types": ["TXT", "NS", "MX"]}` | 200 TXT:OK NS:OK MX:OK | PASS |
| 314 | dns | `{name="example.com", "types": ["SOA", "CAA"]}` | 200 SOA:OK CAA:NODATA | PASS |
| 315 | dns | `{name="aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa` | 400 INVALID_TARGET/BAD_HOST | PASS |
| 316 | dns | `{name="aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa` | 400 VALIDATION_ERROR name | PASS |
