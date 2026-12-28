# visual-fix-2: defects from V001-V011 and W34

Source and tests only. Nothing rebuilt or recaptured, so no screenshot confirms these yet. No Java run; backend NOT TESTED.
Checks: vitest src/i18n, components, workspace, tools/client/api, tools/client/shared, tools/docs: 1842/1842 passed; tsc clean.
The earlier wider run (src/tools, features, lib) had 17547 passed; its 3 failing files were two since fixed and a
vanished temporary test of another worker.

## Fixed
- Security: X-Gitlab-Token redacted (request.ts, http.ts, realtime.ts); documented outputs re-captured.
- "File:" header: comment syntax per language, under shebang / <?php / <?xml (endpoints.ts bundle).
- Option labels and chips: "Url", "Ttl Sec", "Base Ms", "Max Body Mb", "Tls", "Ws ...", camelCase names (localize-detail.ts).
- "volume" choice for requests-per-second and Docker backup/restore/migration; "Per" in Khmer.
- Error messages name the option readably ('Max age' is required).
- Khmer report words: headings, table headers, metric names, two reference lists' sub-headings (i18n/report-words.ts +
  parts/report-words.*.json); CORS tester verdict sentences; request-tester "Request / cURL / DRY RUN".
- English report table headers no longer show camelCase (perceivedBrightnessYiq).
- "Invalid JSON" banner: route lists, commented files and .proto text in a JSON box are not linted as JSON.
- Column-aligned text output scrolls instead of wrapping; multi-box inputs are taller so Upload does not cover the placeholder.
- Cut descriptions: new migrations V91 (55 API tools) and V92 (389 colour tools: internal names removed). Not applied or run.
- Capture harness waits for hydration before clicking Sample (cause of the CORS live request on desktop/tablet; both
  samples are dry-run and fill correctly once hydrated, checked in the running app).

## Not fixed
- Khmer: finding titles, fix advice, formulas, verdict/summary prose and notices written inside engines stay English for
  most of the V001-V011 tools. Only the fixed words listed above are translated.
- nginx scan report in Khmer (own task).
- Khmer option labels that are plain English in the catalogue ("Max body (MB)") stay English.
- Offline banner drawn over the header in some captures: not looked at.
- Sample button is still inert before hydration for a real visitor.

## Already right in current source (recapture only)
Response-schema and gRPC .proto second-box banner, colour() rounding, colour Khmer titles (V89), colour phone
overflow and Khmer table headers (checked color-brightness-calculator at 375 px in the running app).

## Recapture after rebuild (with V91/V92 applied)
Every tool with a FAIL row in claude-V001..V011.csv and claude-W34.csv, except the nginx eight.
