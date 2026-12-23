# Tool hand verification (22 tools)

Each tool was driven in a real Chrome (Playwright) against the running site (http://localhost:3000), with the repo fixtures in `shadowtools/testing/**` (or small files generated for the case), options set the way a user would, and the produced file / result **opened and inspected** (pdfjs-dist, qpdf, pdftotext, exceljs, jsQR, ZXing, shasum). Console and page errors were collected for every run: none occurred.

Run date: 2026-12-23, build served by the Docker stack before these fixes.

## Verdict

| Tool                                   | Result                               | Notes                                                                                                                                                                                                                          |
| -------------------------------------- | ------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| add-page-numbers                       | PASS                                 | With Pages=2-3 numbering counts inside the selection ("Page 1 of 2", "Page 2 of 2"), matching the `2-last` hint (skip a cover). Position verified by coordinates (top right).                                                  |
| barcode-generator                      | PASS                                 |                                                                                                                                                                                                                                |
| barcode-scanner                        | PASS                                 |                                                                                                                                                                                                                                |
| delete-pdf-pages                       | PASS                                 |                                                                                                                                                                                                                                |
| excel-to-json                          | PASS after fix (re-check on rebuild) | Bug found and fixed in source: an unknown sheet name silently exported the first sheet. Needs rebuilt site to re-check. Formula cells with no cached value come out as `=B2+C2` text (by design, covered by an existing test). |
| extract-pdf-pages                      | PASS                                 |                                                                                                                                                                                                                                |
| file-checksum-verifier                 | PASS                                 |                                                                                                                                                                                                                                |
| filter-csv-rows                        | PASS after fix (re-check on rebuild) | Bug found and fixed in source: `equals` / `starts with` / `ends with` did not ignore stray spaces, so `equals Kampot` missed `Kampot`. Needs rebuilt site to re-check.                                                         |
| jpg-to-pdf                             | PASS                                 |                                                                                                                                                                                                                                |
| password-entropy-crack-time-calculator | PASS                                 |                                                                                                                                                                                                                                |
| png-to-pdf                             | PASS                                 |                                                                                                                                                                                                                                |
| protect-pdf                            | PASS                                 |                                                                                                                                                                                                                                |
| qr-code-scanner                        | PASS                                 |                                                                                                                                                                                                                                |
| rearrange-pdf-pages                    | PASS                                 |                                                                                                                                                                                                                                |
| rotate-pdf                             | PASS                                 |                                                                                                                                                                                                                                |
| sign-pdf                               | PASS                                 | Typed signature added to page 1 only; verified as an image object on page 1 and by rendering.                                                                                                                                  |
| sort-csv-rows                          | PASS                                 |                                                                                                                                                                                                                                |
| unlock-pdf                             | PASS                                 | Two steps in the UI: type password, press Unlock, then Remove password. Wrong password shows a clear error.                                                                                                                    |
| vcard-qr-generator                     | PASS                                 |                                                                                                                                                                                                                                |
| watermark-pdf                          | PASS                                 |                                                                                                                                                                                                                                |
| wifi-qr-generator                      | PASS                                 |                                                                                                                                                                                                                                |
| word-to-html                           | PASS                                 | Result tab holds Download; live preview matches output. The page's guide copy says "runs on our server" while the badge says "On your device" (copy only, not changed).                                                        |

## Per-tool evidence

### add-page-numbers

| Input                      | Options                                            | Expected                                                                                       | Actual                                                                                                                                                                                                                                                                                                                            | Result |
| -------------------------- | -------------------------------------------------- | ---------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------ |
| add-page-numbers.pdf (4pp) | format=Page 1 of 10, position=Top right, Pages=2-3 | pages 2,3 stamped (numbered within the selection: 'Page 1 of 2', 'Page 2 of 2'); 1,4 untouched | p1 tail:" and automated pipeline check." head:"Add Page Numbers - Page 1 of 4" ; p2 tail:"ed pipeline check. Page 1 of 2" head:"Add Page Numbers - Page 2 of 4" ; p3 tail:"ed pipeline check. Page 2 of 2" head:"Add Page Numbers - Page 3 of 4" ; p4 tail:" and automated pipeline check." head:"Add Page Numbers - Page 4 of 4" | PASS   |

### barcode-generator

| Input                          | Options            | Expected                                | Actual                                                                                                                                                                                                                                                                         | Result |
| ------------------------------ | ------------------ | --------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------ |
| value SHADOW-123               | Code 128 (default) | decodes to SHADOW-123 as CODE_128       | SHADOW-123 [CODE_128]                                                                                                                                                                                                                                                          | PASS   |
| value 590123412345 (12 digits) | type EAN-13        | check digit added: 5901234123457 EAN_13 | 5901234123457 [EAN_13]                                                                                                                                                                                                                                                         | PASS   |
| value 03600029145 (11 digits)  | type UPC-A         | check digit 2: 036000291452 UPC_A       | 036000291452 [UPC_A]                                                                                                                                                                                                                                                           | PASS   |
| value 12AB                     | type EAN-13        | clear error, no image                   | no image; Value * Numeric types take digits only. EAN, UPC and ISBN: leave off the last digit and it is added for you. Show the number under the bars Enabled Bar colour Background colour RESULT EAN13 codes contain digits only (0-9). Spaces and hyphens are ignored. Fix t | PASS   |

### barcode-scanner

| Input                                                      | Options  | Expected                            | Actual                                                                                                                                                                                                                 | Result |
| ---------------------------------------------------------- | -------- | ----------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------ |
| barcode-scanner.png (known: Code 128 SHADOW-12345)         | defaults | SHADOW-12345, format Code 128       | RESULT CODES FOUND 1 barcode-scanner.png 352 × 100 px Code128 Barcode 12 characters SHADOW-12345 Done 1 files · 364 B 0.01s                                                                                            | PASS   |
| img/sample.jpg                                             | defaults | friendly 'no barcode found' message | RESULT CODES FOUND 0 No code was found. Try a sharper, larger picture with the whole code in view and a plain border around it. sample.jpg 160 × 120 px No code was found in this picture. Done 1 files · 5.4 KB 0.08s | PASS   |
| round-trip: ean13-5901234123457.png from barcode-generator | defaults | 5901234123457 EAN-13                | RESULT CODES FOUND 1 1798014428566-ean13-5901234123457.png 345 × 133 px EAN13 Barcode 13 characters 5901234123457 Done 1 files · 2.4 KB 0.01s                                                                          | PASS   |
| round-trip: upca-036000291452.png                          | defaults | 036000291452 UPC-A                  | RESULT CODES FOUND 1 1798014434621-upca-036000291452.png 345 × 133 px UPCA Barcode 12 characters 036000291452 Done 1 files · 2.1 KB 0.01s                                                                              | PASS   |

### delete-pdf-pages

| Input                      | Options                | Expected                        | Actual                                                                                    | Result |
| -------------------------- | ---------------------- | ------------------------------- | ----------------------------------------------------------------------------------------- | ------ |
| delete-pdf-pages.pdf (4pp) | Pages=2, 4             | 2 pages: orig 1,3               | 2 pages: 1,3                                                                              | PASS   |
| 4pp                        | Pages=1-4 (every page) | refuse: cannot delete all pages | error shown: "Cannot delete every page of the PDF; at least 1 page must remain."; no file | PASS   |

### excel-to-json

| Input                                                          | Options           | Expected                                                          | Actual                                                                                                                                                                                              | Result                 |
| -------------------------------------------------------------- | ----------------- | ----------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------- |
| book.xlsx (Sales: formula w/ cached result, bool, date, blank) | defaults          | Sales rows; Total 255/98; Closed true/false; Date ISO; blank null | [{"Region":"North","Q1":120,"Q2":135,"Total":255,"Closed":true,"Date":"2024-03-15T00:00:00.000Z"},{"Region":"South","Q1":98,"Q2":null,"Total":98,"Closed":false,"Date":"2024-04-01T00:00:00.000Z"}] | PASS                   |
| book.xlsx                                                      | Sheet name=People | [{"Name":"Alice","Age":31},{"Name":"Bob","Age":45}]               | [{"Name":"Alice","Age":31},{"Name":"Bob","Age":45}]                                                                                                                                                 | PASS                   |
| book.xlsx                                                      | Sheet name=Nope   | error 'sheet not found' (not silently the first sheet)            | PRODUCED [{"Region":"North","Q1":120,"Q2":135,"Total":255,"Closed":true,"Date":"2024-03-1                                                                                                           | FAIL (fixed in source) |
| excel-to-csv.xlsx (formulas with NO cached value)              | defaults          | 4 rows; Total = formula text or value                             | ["=B2+C2","=B3+C3","=B4+C4","=B5+C5"]                                                                                                                                                               | PASS                   |

### extract-pdf-pages

| Input                       | Options                | Expected             | Actual                                                                     | Result |
| --------------------------- | ---------------------- | -------------------- | -------------------------------------------------------------------------- | ------ |
| extract-pdf-pages.pdf (4pp) | Pages=1,3-4            | 3 pages: 1,3,4       | 3 pages: 1,3,4                                                             | PASS   |
| 4pp                         | Pages=9 (out of range) | clear error, no file | error shown: "No valid pages matched "9" (document has 4 pages)."; no file | PASS   |

### file-checksum-verifier

| Input                      | Options                                                        | Expected                        | Actual                                                                                                                                                                                                                                                                                                       | Result |
| -------------------------- | -------------------------------------------------------------- | ------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------ |
| file-checksum-verifier.pdf | Expected = SHA-256                                             | match=true, algorithm by length | { "match": true, "verdict": "MATCH: this file is exactly the one the SHA-256 checksum was made from.", "algorithm": "SHA-256", "expected": "5e370838f1f27be36dfb5884cb7f1e3b673c3e24d7ec80f6610a46588306b697", "actual": "5e370838f1f27be36dfb5884cb7f1e3b673c3e24d7ec80f6610a46588306b697", "file": "file-c | PASS   |
| file-checksum-verifier.pdf | Expected = SHA-1 (UPPERCASE)                                   | match=true, algorithm by length | { "match": true, "verdict": "MATCH: this file is exactly the one the SHA-1 checksum was made from.", "algorithm": "SHA-1", "expected": "cd276d65e4565da2c5da64bb32481849a2ed8dea", "actual": "cd276d65e4565da2c5da64bb32481849a2ed8dea", "file": "file-checksum-verifier.pdf", "sizeBytes": 2663 }           | PASS   |
| file-checksum-verifier.pdf | Expected = MD5                                                 | match=true, algorithm by length | { "match": true, "verdict": "MATCH: this file is exactly the one the MD5 checksum was made from.", "algorithm": "MD5", "expected": "cbaefea8af45140dd7a1fbc477763761", "actual": "cbaefea8af45140dd7a1fbc477763761", "file": "file-checksum-verifier.pdf", "sizeBytes": 2663 }                               | PASS   |
| file-checksum-verifier.pdf | Expected = SHA-256 padded with spaces + colons style? (spaces) | match=true, algorithm by length | { "match": true, "verdict": "MATCH: this file is exactly the one the SHA-256 checksum was made from.", "algorithm": "SHA-256", "expected": "5e370838f1f27be36dfb5884cb7f1e3b673c3e24d7ec80f6610a46588306b697", "actual": "5e370838f1f27be36dfb5884cb7f1e3b673c3e24d7ec80f6610a46588306b697", "file": "file-c | PASS   |
| file-checksum-verifier.pdf | Expected = SHA-256 wrong (last char changed)                   | match=false                     | { "match": false, "verdict": "NO MATCH: this file is different from the one the checksum was made from. Do not trust it.", "algorithm": "SHA-256 / SHA3-256", "expected": "5e370838f1f27be36dfb5884cb7f1e3b673c3e24d7ec80f6610a46588306b690", "actual": { "sha256": "5e370838f1f27be36dfb5884cb7f1e3b673c3e2 | PASS   |

### filter-csv-rows

| Input                                            | Options                                 | Expected                                               | Actual                                                                                                                                                                                                                                                                      | Result                 |
| ------------------------------------------------ | --------------------------------------- | ------------------------------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------- |
| filter-csv-rows.csv (5 rows)                     | Keep, score is greater than 70          | header + Alice, Bob, Cara, Bob (Dan 65.25 out)         | name,age,city,email,score / Alice,31,Phnom Penh,alice@example.com,88.5 / Bob,45,Siem Reap,bob@example.com,72 / Cara,,Battambang,cara@example.com,91 / Bob,45,Siem Reap,bob@example.com,72                                                                                   | PASS                   |
| filter-csv-rows.csv                              | Remove rows where age is empty          | Cara removed; 4 data rows                              | name,age,city,email,score / Alice,31,Phnom Penh,alice@example.com,88.5 / Bob,45,Siem Reap,bob@example.com,72 / Bob,45,Siem Reap,bob@example.com,72 / Dan,29, Kampot ,dan@example.com,65.25                                                                                  | PASS                   |
| filter-csv-rows.csv                              | Keep, city contains 'siem' (lower-case) | Bob x2 (Siem Reap) if case-insensitive                 | name,age,city,email,score / Bob,45,Siem Reap,bob@example.com,72 / Bob,45,Siem Reap,bob@example.com,72                                                                                                                                                                       | PASS                   |
| filter-csv-rows.csv (city ' Kampot ' has spaces) | Keep, city equals Kampot                | Dan kept (padding ignored) - or documented exact match | name,age,city,email,score                                                                                                                                                                                                                                                   | FAIL (fixed in source) |
| filter-csv-rows.csv                              | column=nonexistent                      | clear error naming the column                          | error: e The first row is a header · Detect automatically · Detect automatically Options Share History Flip layout Focus FILES Replace file Drop files here or click to browse .csv, .tsv, .txt · up to 200 MB Clear 1 file ready · 216 B total CSV filter-csv-rows.csv 216 | PASS                   |

### jpg-to-pdf

| Input                           | Options                       | Expected                       | Actual                                                                                                                                                                                                                                                                                                       | Result |
| ------------------------------- | ----------------------------- | ------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------ |
| jpg-to-pdf.jpg + img/sample.jpg | A4, auto orientation, combine | 1 PDF, 2 pages                 | 2 pages 842x595,842x595                                                                                                                                                                                                                                                                                      | PASS   |
| sample.pdf (not an image)       | defaults                      | rejects non-image with message | FILES Drop one or more JPG images Choose files Combine into one PDF or save individual PDFs locally sample.pdf: not a .jpg / .jpeg file OPTIONS Page size A4 · 210 × 297 mm Orientation Auto (match each image) Margin (pt) Combine all images into one PDF Enabled Add a file to continue. Clear Create PDF | PASS   |

### password-entropy-crack-time-calculator

| Input                      | Options                              | Expected                                                                                                                                     | Actual                                                                  | Result |
| -------------------------- | ------------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------- | ------ |
| typed password Tr0ub4dor&3 | (typed mode)                         | 11 chars, pool 94, 72.1 bits=11*log2(94), 5.063e21 combos; avg time = combos/2/rate (offline GPU 1e10/s = ~8,022 years; 1e12/s = 80.2 years) | bits 72.1; len 11; pool 94; comb 5.063e+21; GPU 8,022 y; cluster 80.2 y | PASS   |
| describe mode              | length=12, default 3 character kinds | 12*log2(62)=71.45 bits if kinds are a-z,A-Z,0-9                                                                                              | bits 71.5; pool 62                                                      | PASS   |
| describe mode              | length=12 + other characters '!@#'   | pool grows by 3 (65), bits=12*log2(65)=72.27                                                                                                 | pool 65; bits 72.3                                                      | PASS   |

### png-to-pdf

| Input                           | Options           | Expected       | Actual                  | Result |
| ------------------------------- | ----------------- | -------------- | ----------------------- | ------ |
| png-to-pdf.png + img/sample.png | A4, auto, combine | 1 PDF, 2 pages | 2 pages 842x595,842x595 | PASS   |

### protect-pdf

| Input                 | Options                 | Expected                                          | Actual                                                                                                                                                              | Result |
| --------------------- | ----------------------- | ------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------ |
| protect-pdf.pdf (4pp) | Open password=Secret123 | no-pw fails, wrong fails, right opens 4pp, AES256 | nopw:PasswordException:No password wrong:PasswordException:Incorrect Pa right:4pp enc:R = 6 P = -1084 User password = Secret123 Supplied password is owner password | PASS   |

### qr-code-scanner

| Input                                                             | Options  | Expected                           | Actual                                                                                                                                                                                                                                                                                                                                     | Result |
| ----------------------------------------------------------------- | -------- | ---------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------ |
| qr-code-scanner.png (known: https://shadowtools.example/qr-check) | defaults | decoded text/URL shown, not opened | RESULT CODES FOUND 1 qr-code-scanner.png 296 × 296 px QRCode Link 36 characters https://shadowtools.example/qr-check Done 1 files · 382 B 0.02s                                                                                                                                                                                            | PASS   |
| img/sample.jpg (a photo, no QR)                                   | defaults | friendly 'no code found' message   | RESULT CODES FOUND 0 No code was found. Try a sharper, larger picture with the whole code in view and a plain border around it. sample.jpg 160 × 120 px No code was found in this picture. Done 1 files · 5.4 KB 0.03s                                                                                                                     | PASS   |
| round-trip: vcard-qr.png made by vcard-qr-generator               | defaults | decodes vCard (Sok Dara)           | RESULT CODES FOUND 1 1798014203828-vcard-qr.png 552 × 552 px QRCode Contact 232 characters BEGIN:VCARD VERSION:3.0 N:Dara;Sok;;; FN:Sok Dara ORG:ShadowTools TITLE:Engineer TEL;TYPE=WORK,VOICE:+85512345678 EMAIL;TYPE=INTERNET:sok@example.com URL:https://example.com ADR;TYPE=WORK:;;;Phnom Penh;;;Cambodia END:VCARD Done 1 files · 1 | PASS   |
| round-trip: wifi-qr.png made by wifi-qr-generator                 | defaults | decodes Wi-Fi (Cafe WiFi / Guest)  | RESULT CODES FOUND 1 1798014199143-wifi-qr.png 264 × 264 px QRCode Wi-Fi 23 characters WIFI:T:nopass;S:Guest;; Network: Guest · Security: nopass · Has a password: No Done 1 files · 401 B 0.02s                                                                                                                                           | PASS   |

### rearrange-pdf-pages

| Input                         | Options            | Expected      | Actual           | Result |
| ----------------------------- | ------------------ | ------------- | ---------------- | ------ |
| rearrange-pdf-pages.pdf (4pp) | Page order=3,1,4,2 | order 3,1,4,2 | 4 pages: 3,1,4,2 | PASS   |

### rotate-pdf

| Input                | Options          | Expected             | Actual                                                                       | Result |
| -------------------- | ---------------- | -------------------- | ---------------------------------------------------------------------------- | ------ |
| rotate-pdf.pdf (4pp) | Pages=2-3, 90 cw | rot 0,90,90,0        | rot 0,90,90,0                                                                | PASS   |
| 4pp                  | Pages=abc        | clear error, no file | error shown: "No valid pages matched "abc" (document has 4 pages)."; no file | PASS   |

### sign-pdf

| Input              | Options                                               | Expected                       | Actual                                                                                 | Result |
| ------------------ | ----------------------------------------------------- | ------------------------------ | -------------------------------------------------------------------------------------- | ------ |
| sign-pdf.pdf (4pp) | Type tab, name "Jane Tester", Add to page 1, Sign PDF | signature image only on page 1 | 4pp; one image+smask on page 1 only; render shows blue script Jane Tester bottom right | PASS   |

### sort-csv-rows

| Input                         | Options                | Expected                                               | Actual                                                                                                                                                                                                                                                                      | Result |
| ----------------------------- | ---------------------- | ------------------------------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------ |
| sort-csv-rows.csv             | age, A to Z, auto      | Dan 29, Alice 31, Bob 45, Bob 45, Cara (empty) last    | name:age Dan:29 Alice:31 Bob:45 Bob:45 Cara:                                                                                                                                                                                                                                | PASS   |
| sort-csv-rows.csv             | age, Z to A            | Bob,Bob,Alice,Dan then empty Cara last                 | name:age Bob:45 Bob:45 Alice:31 Dan:29 Cara:                                                                                                                                                                                                                                | PASS   |
| nums.csv (n=10,9,100,2,blank) | n, A to Z, auto-detect | numeric: 2,9,10,100, blank last                        | n,2,9,10,100,                                                                                                                                                                                                                                                               | PASS   |
| nums.csv                      | n, Text                | text order: 10,100,2,9, blank last                     | n,10,100,2,9,                                                                                                                                                                                                                                                               | PASS   |
| nums.csv                      | d, Dates A to Z        | 2022-01-01,2023-07-04,2024-02-01,2024-02-15,2024-12-01 | d,2022-01-01,2023-07-04,2024-02-01,2024-02-15,2024-12-01                                                                                                                                                                                                                    | PASS   |
| sort-csv-rows.csv             | column=zzz             | clear error                                            | error: tically · Detect automatically Options Share History Flip layout Focus FILES Replace file Drop files here or click to browse .csv, .tsv, .txt · up to 200 MB Clear 1 file ready · 216 B total CSV sort-csv-rows.csv 216 B Preview Try a sample Paste CSV text instea | PASS   |

### unlock-pdf

| Input                            | Options                       | Expected                                     | Actual                                                                                                                                                                                                                | Result |
| -------------------------------- | ----------------------------- | -------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------ |
| unlock-pdf-password-88889999.pdf | password=88889999             | opens w/o password, 2pp (fixture is 2 pages) | 2pp: Unlock PDF test - page 1 This                                                                                                                                                                                    | PASS   |
| unlock-pdf-password-88889999.pdf | password=wrongpass (negative) | clear error, no download                     | error shown: the password never leaves your device. PDF unlock-pdf-password-88889999.pdf 2.4 KB Password protected Enter the password this PDF opens with. Unlock That password didn't work. Passwords are case-sensi | PASS   |

### vcard-qr-generator

| Input                                                                   | Options  | Expected                                            | Actual                                                                                                                                                                                                                                                       | Result |
| ----------------------------------------------------------------------- | -------- | --------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------ |
| Sok Dara, ShadowTools, Engineer, phone, email, url, Phnom Penh/Cambodia | defaults | vCard payload with N/FN/ORG/TITLE/TEL/EMAIL/URL/ADR | BEGIN:VCARD \| VERSION:3.0 \| N:Dara;Sok;;; \| FN:Sok Dara \| ORG:ShadowTools \| TITLE:Engineer \| TEL;TYPE=WORK,VOICE:+85512345678 \| EMAIL;TYPE=INTERNET:sok@example.com \| URL:https://example.com \| ADR;TYPE=WORK:;;;Phnom Penh;;;Cambodia \| END:VCARD | PASS   |

### watermark-pdf

| Input                   | Options                      | Expected                  | Actual                       | Result |
| ----------------------- | ---------------------------- | ------------------------- | ---------------------------- | ------ |
| watermark-pdf.pdf (4pp) | text=CONFIDENTIAL, Pages=1,3 | WM text on pages 1,3 only | n=4 wm=true,false,true,false | PASS   |

### wifi-qr-generator

| Input                                                         | Options       | Expected                                    | Actual                                      | Result |
| ------------------------------------------------------------- | ------------- | ------------------------------------------- | ------------------------------------------- | ------ |
| SSID 'Cafe WiFi', WPA, password p@ss;word:1\x (; : \ special) | defaults      | WIFI:T:WPA;S:Cafe WiFi;P:p@ss\;word\:1\\x;; | WIFI:T:WPA;S:Cafe WiFi;P:p@ss\;word\:1\\x;; | PASS   |
| SSID Guest                                                    | Security=open | WIFI:T:nopass;S:Guest;;                     | WIFI:T:nopass;S:Guest;;                     | PASS   |

### word-to-html

| Input                                           | Options                             | Expected                                             | Actual                            | Result |
| ----------------------------------------------- | ----------------------------------- | ---------------------------------------------------- | --------------------------------- | ------ |
| word-to-html.docx (H1, 2 paras, 3x3 table, png) | defaults (full page, images inline) | <!doctype>, <h1>, <table> with R0C0..R2C2, data: img | 3463B h1=true table=true img=true | PASS   |

## Bugs fixed (with regression tests)

- `excel-to-json`: unknown sheet name now raises SHEET_NOT_FOUND (names the sheets in the workbook) instead of exporting the first sheet; sheet match is case-insensitive. Test: `src/tools/client/json/__tests__/json-all-tools.test.ts`.
- `filter-csv-rows`: `equals`, `does not equal`, `starts with`, `ends with` ignore spaces around the cell and the typed value (`contains` still sees spaces). Test: `src/tools/client/csv/__tests__/filter-trim.test.ts`.

Re-check after the next site rebuild: `excel-to-json` (Sheet name `Nope` must show an error; `People` must give the People rows) and `filter-csv-rows` (city equals `Kampot` on `filter-csv-rows.csv` must keep Dan).
