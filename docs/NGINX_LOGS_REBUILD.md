# Nginx log tools: review of the rebuilt files

Date: 2026-12-24.

The files below are a rebuild. The originals were hidden from git by a `.gitignore` rule (`logs/`), so they cannot be compared with the new code.

- `shadowtools/frontend/src/tools/client/nginx/logs/`: `parse.ts`, `engine.ts`, `access-tools.ts`, `error-tools.ts`
- `shadowtools/frontend/src/workspace/screens/nginx/logs/log-input.tsx`

The root `.gitignore` now has `!shadowtools/frontend/src/**/logs/`. Whether git tracks the files was not checked here.

## Method and limits

The first pass was a review by reading only. The findings were then fixed and covered by `shadowtools/frontend/src/tools/client/nginx/__tests__/log-findings.test.ts`.

Run on Windows after the fixes: vitest on `src/tools/client/nginx` and `src/workspace/__tests__/lib.test.ts` (11 files, 356 tests passed), and eslint and prettier on the edited files. The tests were written with the fixes; they were not run against the old code.

## What matches

- Importers resolve: `scan-tools.ts` imports the two tool files, `screens/nginx/analyze/index.ts` imports `LogInput` for the 8 log slugs, and the tests import `parseCombined`, `parseJsonLine`, `parseLeef` and `customParser`.
- The 9 slugs (8 log analyzers and the status analyzer) match the tests and V57. V58 sets `ngx_%` tools to `READY`.
- The documented behaviour is present: 200 MB file limit, `.gz` through `DecompressionStream`, chunked reading with a yield every 20,000 lines, reservoir percentiles, request text as evidence.
- The `studio.scan.*` message keys used by `log-input.tsx` exist in EN and KH.
- LEEF attribute names written by the LEEF generator are the ones the parser reads.

## Fixed

Probable bugs from the review:

1. **User agent kept its closing quote** (`COMBINED_RE`). A `-` agent is now missing, and escaped quotes are kept.
2. **Raw NGINX Plus output was rejected.** The status analyzer now reads the body of `/api/<n>/connections`, `/http/server_zones` or `/http/upstreams`, as well as the combined `{connections, http}` object. One endpoint per paste. The help text says so.
3. **Multi-part `log_format` matched nothing.** Several quoted strings are now joined, with `\'`, `\"`, `\\`, `\t`, `\n` and `\r` unescaped. Without the `log_format` directive, only single-quoted lists are joined, so `"$remote_addr" "$status"` stays literal.

Resource use, detection and privacy:

- A `.gz` file stops with an error once it unpacks past 1 GB. Lines over 64 KB are skipped and counted in a note.
- URL decoding works on each valid `%XX` run, so `%zz` or bad UTF-8 no longer hides SQL injection or XSS.
- Share links carry no text input for the 8 log analyzers and the status analyzer (`canShareInputs` in `workspace/lib/sensitive.ts`). The slug list moved to `logs/slugs.ts`.

Accuracy and formats:

- Upstream analyzer: `-` entries keep their place, and ` : ` (internal redirect) is not counted as a retry.
- Traffic timeline: empty buckets are shown and count in the spike average; multi-day logs get `MM-DD HH:MM` labels.
- Timeout finding: requires a request of 59.5 s or more **and** status 504 or 499, or an upstream status of 504.
- Percentile sampling is seeded, so results repeat.
- Lines with a syslog header are parsed. LEEF 2.0 without a delimiter field and epoch timestamps (`$msec`) are accepted.

## Remaining risks

- Plain files are limited to 200 MB, `.gz` files to 200 MB compressed and 1 GB unpacked. Parsing runs on the main thread, and Cancel discards the result but does not stop the reading.
- `minuteReqs` and `minuteBytes` in the traffic analyzer are not capped, and the other map caps are large in combination.
- A custom format with several adjacent or free-text variables can still backtrack heavily; the line limit only bounds it.
- When a map is full, new keys are dropped without a note, so unique IP counts and top lists can be low.
- Only one level of URL decoding is applied, so double-encoded payloads are not detected.
- V57 seeds `"files": null` for tools whose screen accepts a file.
- The status analyzer's public mode sends the URL to the scan API, while its seeded description says data stays in the browser.

## Documentation coverage

`NGINX_TOOLS.md` agrees with the code on the points above under "What matches". `SCAN_TOOLS_VERIFY.md` and `verify-scan-tools.mjs` exercise public mode; they do not verify the log parsers.

## Not verified

- Browser use of the file picker, share button and large or `.gz` files: not run.
- Docker rebuild: not run.
- `specs:check`: not run (one help text changed in `error-tools.ts`).
