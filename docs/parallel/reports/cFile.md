# cFile: F079 (13) and A24 (24) browser file tools

Method: headless system Chrome via playwright-core against http://127.0.0.1:3000, real file inputs, Run, real download, no screenshots. Samples made with ffmpeg, sharp and the repo's testing/pdfs fixtures in the scratchpad. Oracles: ffprobe, sharp, pdfinfo, tesseract OCR, volumedetect. Also ran the existing real-Chrome engine suites: `TOOLS_MEDIA_BROWSER_TESTS=1 vitest run video-files-browser audio-files-browser` = 25 passed (they hold the option-specific assertions).

Result: 36 PASS, 1 NOT TESTED, 0 FAIL. No code changed; no defects found. See cFile-tools.csv.

Findings and limits:
- Default-option UI runs are no-ops for volume, speed-pitch, trimmer, speed, rotate, resizer; their option-driven correctness rests on the engine suite (real Chrome), not on UI option changes. Option changes through the UI were not exercised.
- powerpoint-to-pdf and word-to-pdf output a page that is one embedded JPEG, so the PDF has no selectable text. Verified by OCR. Product limitation, not recorded as defect.
- Console showed CORS errors for http://localhost:8081 tool-usage tracking only because the test origin was 127.0.0.1; environmental.
- A single-slide PPTX downloads a PNG, not a ZIP; multi-slide ZIP not run through the UI.
- free-api: service on :8082 not running; playground falls back to the saved contract. NOT TESTED.
- A17/A18 items (copy, reset, invalid input) were not covered here.

RESULT: done
