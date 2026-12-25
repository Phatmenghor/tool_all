# Nginx Log Analyzers Rebuild Notes

## Background

The original Nginx log analyzer source files were never committed to git because `.gitignore` previously ignored `logs/` directories (now fixed). This document records the rebuild of the missing browser-side log analyzer modules and log file input screen on Windows.

## Rebuilt Files

- `shadowtools/frontend/src/tools/client/nginx/logs/parse.ts`
  - Access log parsers: `parseCombined` (nginx `combined` and `main` formats plus trailing `key=value` / `key="value"` tokens), `parseJsonLine`, `parseLeef` (LEEF 1.0 tab-delimited and LEEF 2.0 custom delimiter), `customParser` (compiles pasted nginx `log_format` strings/directives), and `detectAccessFormat`.
  - Error log parser: `parseErrorLine` (timestamp, severity level, pid/tid/cid, message, client, server, request, upstream, host).
- `shadowtools/frontend/src/tools/client/nginx/logs/engine.ts`
  - Browser-only streaming reader (`streamLogLines`, `streamAccessLog`) supporting pasted text and local files up to 200 MB (`MAX_LOG_BYTES`), including `.gz` decompression via `DecompressionStream("gzip")`.
  - Reports progress via `onProgress` and yields to the main thread every 20,000 lines.
  - Bounded-memory helpers: `Reservoir` sampler for latency percentiles, capped `bump` map counters, `topN`, `formatBytes`, `formatSeconds`, and `isPrivateIp`.
- `shadowtools/frontend/src/tools/client/nginx/logs/access-tools.ts`
  - Registers 7 access-log tools via `defineScanTool`, matching option names, labels, defaults, and bounds in `docs/nginx-tool-specs.json` and `V57`/`V58`:
    1. `nginx-access-log-analyzer`
    2. `nginx-http-status-code-analyzer`
    3. `nginx-request-traffic-analyzer`
    4. `nginx-response-time-analyzer`
    5. `nginx-ip-traffic-analyzer`
    6. `nginx-upstream-response-analyzer`
    7. `nginx-suspicious-request-analyzer`
- `shadowtools/frontend/src/tools/client/nginx/logs/error-tools.ts`
  - Registers `nginx-error-log-analyzer` (streams `error.log`, groups by severity, matches `ERROR_PATTERNS` / `matchError` from `diagnose/troubleshoot-db.ts`) and `nginx-status-analyzer` (`stub_status` text, NGINX Plus API JSON, and public URL mode via `collectHttp` with SSRF-protected scanner error handling).
- `shadowtools/frontend/src/workspace/screens/nginx/logs/log-input.tsx`
  - Browser-only `LogInput` panel wired to `screens/nginx/analyze/index.ts`.
  - Uses the i18n keys in `parts/nginx-scan.{en,kh}.json` (`studio.scan.openLog`, `removeLog`, `logHint`, `logTooBig`, `logText`, `pasteIgnored`).
  - Files are read in the browser only (`session.setFiles([file])`) and never uploaded; files over 200 MB show an inline alert and are refused by the engine.

## Verification

### Automated Tests (Vitest)

Command:
```powershell
npx vitest run src/tools/client/nginx/__tests__ src/tools/client/nginx/analyze/__tests__
```

Result: **10 test files passed, 341 tests passed, 0 failed** (37.02s):
- `src/tools/client/nginx/analyze/__tests__/hostile-input.test.ts`: 11 passed
- `src/tools/client/nginx/__tests__/core.test.ts`: 17 passed
- `src/tools/client/nginx/__tests__/scan-tools.test.ts`: 50 passed (including 29-slug registration check, access/error/status/suspicious analyzers, and 60,000-line streaming file test)
- `src/tools/client/nginx/__tests__/logging-tools.test.ts`: 11 passed (round-trip through `parseCombined`, `customParser`, `parseJsonLine`, `parseLeef`)
- `src/tools/client/nginx/__tests__/log-findings.test.ts`: 21 passed
- `src/tools/client/nginx/__tests__/security.test.ts`: 45 passed
- `src/tools/client/nginx/__tests__/tools.test.ts`: 86 passed
- `src/tools/client/nginx/__tests__/commands-injection.test.ts`: 13 passed
- `src/tools/client/nginx/__tests__/testers.test.ts`: 7 passed
- `src/tools/client/nginx/__tests__/injection.test.ts`: 80 passed

### Lint & Typecheck

- `npx eslint` on all 5 rebuilt files: **0 errors, 0 warnings**.
- `npx tsc --noEmit`: **0 TypeScript errors** in `src/tools/client/nginx/` and `src/workspace/screens/nginx/` (unrelated pre-existing errors exist only in stale `.next/dev/types/validator.ts` generated files).

## What Is Unverified

- **Live browser UI interaction**: `LogInput` was not interactively clicked or visually inspected in a running browser/Next.js dev server (including `.gz` file picking via browser `DecompressionStream` and drag/drop or Khmer locale rendering).
- **Live public scanner end-to-end check**: `scripts/verify-scan-tools.mjs` against a running backend (`http://localhost:8080`/`8081`) was not executed (no Docker rebuild/restart was performed per instructions).
- **Full `next build` / full-repo test suite**: Only the Nginx test suites, ESLint on the 5 rebuilt files, and `tsc --noEmit` were run; other subcategories and backend JUnit tests were not run.
- **Large 200 MB `.gz` browser memory/performance test**: Streaming was tested at 60,000 plain-text lines in Vitest, not with a 200 MB compressed file in Chrome/Firefox.
