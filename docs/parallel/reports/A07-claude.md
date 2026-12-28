# A07, Claude, 2026-12-28

Scope: the 123 NOT TESTED, BLOCKED and FAIL rows of codex-tools.csv. Results per tool: claude-a07-tools.csv.

- PASS 98, FAIL 0, NOT TESTED 25.
- The four json-schema rows cite the A05 assertions in antigravity-tools.csv (not rerun here).
- Nginx network checkers: pasted-output mode only; live public scans were not run.
- pdf-to-powerpoint: page rendering was injected. merge-excel-workbooks: engine only, its UI was not opened.

NOT TESTED (need a real browser, audio/video also ffmpeg): 8 audio, 10 video, webp-to-png, png-to-webp,
webp-to-jpg, jpg-to-webp, powerpoint-to-images, powerpoint-to-pdf, word-to-pdf.

Fixes
- client/sec/index.ts: password length counted UTF-16 units instead of characters.
- client/nginx/diagnose/net-tools.ts, http-tools.ts: openssl's "TLSv1" (TLS 1.0) passed as a modern protocol.

New tests: client/nginx/__tests__/a07-checkers.test.ts, client/sec/__tests__/a07-crack-time.test.ts,
pdf/__tests__/a07-converters.test.ts. No browser UI review, tsc or build was run.
