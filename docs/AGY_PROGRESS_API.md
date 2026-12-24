# API Tools progress (brief: docs/API_TOOLS_BRIEF.md, manifest: docs/api-tools-manifest.json, 579 tools, 21 groups, Flyway V69)

## Architecture (decided)
- Engines: shadowtools/frontend/src/tools/client/api/ (core/spec.ts ApiTool shape, core/request.ts RequestSpec + cURL parser/writer + raw HTTP, core/fields.ts shared option dictionary, tools/<family>.ts one file per family, reference/index.ts, index.ts exports API_TOOLS + API_ENGINES).
- Client category key "api-tools" in client/slugs.ts + client/index.ts (to do).
- Docs: generated from ApiTool data + family templates (src/tools/docs/api/), examples captured from real engine output and verified by test.
- Seed: scripts/export-api-specs.mjs -> backend V69__api_tools.sql (file name must end with __api_tools.sql).
- Network tools send from the browser only (fetch/WebSocket/EventSource), `dryRun` option for docs/tests, no server relay is built (decision recorded in docs/API_TOOLS.md).

## Done
- core/spec.ts, core/request.ts, core/fields.ts, __tests__/helpers.ts, stubs for all tools/*.ts and index.ts.

## Remaining
- everything else (see per-family status below as agents report)

## request-testing agent (group api-request-and-testing, 30 slugs): DONE
- Files: api/tools/request-testing.ts (+ -net, -pure, -local), api/core/vars.ts (shared {{var}} substitution, secret masking, JSONPath-lite `getPath`), api/core/http-assert.ts (response parser, assertion lines, JSON/header diff), api/core/net-tool.ts (shared network option block, request assembly, report, `netHooks.fetchImpl` test hook).
- Tests: api/__tests__/request-testing.test.ts, 39 passing (fake fetchImpl only: timeout, truncation, forbidden headers, redirect, CORS failure, chain, upload/download hash). eslint, prettier, tsc clean for these files.
- Honest limits: browser fetch only (CORS, no cookies/Host/Origin); upload/multipart bodies injected through a fetchImpl wrapper because send.ts builds empty file parts; history/collection/environment/variable tools are local, stateless inspectors (no persistence); response-time numbers are browser-measured.

## api-code-generators (36 slugs) - done
- Files: api/core/endpoints.ts (model, OpenAPI3/Swagger2/endpoint-list parser, naming, per-language escapers), core/gen-util.ts, gen-java.ts, gen-js.ts, gen-py.ts, gen-dotnet-php.ts, gen-native.ts, gen-shell.ts; tools/codegen-tools.ts (CODEGEN_TOOLS); __tests__/codegen-tools.test.ts (127 tests, all pass).
- Syntax checks run for real where a toolchain exists: node --check, TypeScript transpile diagnostics, python py_compile, ruby -c, swiftc -parse, dart format, bash -n, javac (Java client). Not checked (no toolchain locally): php, go, rust, C#, Kotlin, PowerShell, Spring/Nest compile (need dependencies): string-level assertions only; coordinator docker check recommended.
- Limits: clients return untyped JSON (typed only for TS/Next/Flutter DTOs); servers are scaffolds returning the sample response; Nest/Next/Spring auth is a guard/filter on env credentials only.

## curl-tools (32 slugs) - done
- Files: api/core/codegen.ts (CODE_LANGS, generateCode, STRING_LITERALS, postmanCollection, openApiDocument, inferSchema), api/core/curl-import.ts (safe JS-literal parser: parseFetchCall, parseAxiosCall; parsePostmanRequest), api/tools/curl.ts (+ curl-2.ts with the 22 cURL-to-X tools), api/__tests__/curl.test.ts (40 tests, all pass; tsc, eslint, prettier clean for these files).
- Syntax checks run for real: node --check (fetch/axios/nodejs), TypeScript transpile diagnostics, python py_compile, ruby -c, javac (java.net.http), swiftc -parse; string literals of js/python/ruby/java evaluated back to the original value. Not checkable here (no toolchain): php, go, dotnet, rustc, kotlin, dart, powershell, Spring (string-level assertions only).
- Limits: parseCurl normalises CR to LF inside quotes (core/request.ts, not changed); -k/proxy are never applied to generated code (noted in a comment); wget cannot send multipart.

## http-tools (27 slugs) - DONE
- Files: api/core/{http,http-base,http-cookie,http-status,http-analyze}.ts (shared engines, `core/http` re-exports base/cookie/status), api/tools/{http,http-headers,http-misc,http-network,http-common}.ts, api/__tests__/http.test.ts.
- Tests: 48 vitest tests pass (expectToolsComplete + core vectors: RFC 2617 digest, md5/fnv, RFC 9110 13.2.2 conditional precedence, ranges, cookies 6265bis prefixes, negotiation, chain/compression/version analyzers, injection and hostile input, fake-fetch network tests). tsc/eslint/prettier clean for these files.
- Honest limits: browser cannot see redirect hops, negotiated HTTP version (only Resource Timing nextHopProtocol when exposed) or raw Content-Encoding; the 5 network tools also analyse pasted curl output and print the curl command. Public Suffix List not checked; brotli/zstd sizes not measurable in browser.
- Reusable exports for Learning & References: STATUS_CODES, STATUS_BY_CODE, METHODS_TABLE, KNOWN_HEADERS, MIME_TABLE, VERSION_FACTS.
