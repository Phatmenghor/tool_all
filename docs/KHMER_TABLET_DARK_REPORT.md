# Khmer, tablet and dark-mode sweep (292 tools)

Method: headless Chrome, Khmer (cookie `NEXT_LOCALE=kh`), sample loaded where a Sample button exists. Widths 375, 768, 1280; light and dark. Checks: leftover English, horizontal overflow, clipped text, contrast under 3:1, console errors. Sweep ran on the build before the fixes below; tools marked "re-check" need a look after a rebuild.

Columns: C = combos scanned (of 6: 1280L, 768D, 768L, 375D, 375L, 1280D; json-tools got 1280L(part), 768D, 768L, 375D). Overflow = max horizontal overflow in px (0 = none).


## pdf-or-other (22 tools)

| Tool | C | Overflow | Findings | Fixed |
| --- | --- | --- | --- | --- |
| add-page-numbers | 6 | 0 | 7 English option/label strings; 2 English strings from engine/backend content (e.g. "Yes. Enter a range such as 2- in Pages.") | catalogText Khmer lookup (re-check) |
| compress-pdf | 6 | 0 | 4 English option/label strings; 2 English strings from engine/backend content (e.g. "Why did my file barely shrink?") | catalogText Khmer lookup (re-check) |
| delete-pdf-pages | 6 | 0 | 2 English option/label strings; 2 English strings from engine/backend content (e.g. "Can I delete every page?") | catalogText Khmer lookup (re-check) |
| excel-to-pdf | 6 | 0 | 2 English option/label strings; 2 English strings from engine/backend content (e.g. "Set a print area / fit-to-width in Excel befo") | catalogText Khmer lookup (re-check) |
| extract-pdf-pages | 6 | 0 | 2 English option/label strings; 2 English strings from engine/backend content (e.g. "Numbers, ranges and open ranges: 1-3,5,8-") | catalogText Khmer lookup (re-check) |
| jpg-to-pdf | 6 | 0 | 6 English option/label strings; 2 English strings from engine/backend content (e.g. "Is photo orientation respected?") | catalogText Khmer lookup (re-check) |
| merge-pdf | 6 | 0 | 3 English option/label strings; 2 English strings from engine/backend content (e.g. "Can I merge protected PDFs?") | catalogText Khmer lookup (re-check) |
| pdf-to-excel | 6 | 0 | 2 English option/label strings; 4 English strings from engine/backend content (e.g. "Tables with visible ruling lines or clear col") | catalogText Khmer lookup (re-check) |
| pdf-to-jpg | 6 | 0 | 4 English option/label strings; 2 English strings from engine/backend content (e.g. "High resolution on many pages produces very l") | catalogText Khmer lookup (re-check) |
| pdf-to-png | 6 | 0 | 4 English option/label strings | catalogText Khmer lookup (re-check) |
| pdf-to-powerpoint | 6 | 0 | 3 English option/label strings; 2 English strings from engine/backend content (e.g. "Is the text editable?") | catalogText Khmer lookup (re-check) |
| pdf-to-word | 6 | 0 | 2 English option/label strings; 1 English strings from engine/backend content (e.g. "Include images, Keep page breaks") | catalogText Khmer lookup (re-check) |
| png-to-pdf | 6 | 0 | 6 English option/label strings | catalogText Khmer lookup (re-check) |
| powerpoint-to-pdf | 6 | 0 | 2 English option/label strings; 2 English strings from engine/backend content (e.g. "No. Slides become static pages.") | catalogText Khmer lookup (re-check) |
| protect-pdf | 6 | 0 | 5 English option/label strings; 2 English strings from engine/backend content (e.g. "Do you store my password?") | catalogText Khmer lookup (re-check) |
| rearrange-pdf-pages | 6 | 0 | 2 English option/label strings; 1 English strings from engine/backend content (e.g. "Yes. List it more than once: 1,1,2.") | catalogText Khmer lookup (re-check) |
| rotate-pdf | 6 | 0 | 3 English option/label strings; 2 English strings from engine/backend content (e.g. "No. Only the page rotation flag changes.") | catalogText Khmer lookup (re-check) |
| sign-pdf | 6 | 0 | 2 English option/label strings; 2 English strings from engine/backend content (e.g. "It is a visual electronic signature. It is no") | catalogText Khmer lookup (re-check) |
| split-pdf | 6 | 0 | 2 English option/label strings; 2 English strings from engine/backend content (e.g. "One result is a PDF; several results are pack") | catalogText Khmer lookup (re-check) |
| unlock-pdf | 6 | 0 | 1 English option/label strings; 2 English strings from engine/backend content (e.g. "Remove password") | catalogText Khmer lookup (re-check) |
| watermark-pdf | 6 | 0 | 6 English option/label strings; 2 English strings from engine/backend content (e.g. "Can the watermark be removed?") | catalogText Khmer lookup (re-check) |
| word-to-pdf | 6 | 0 | 2 English option/label strings; 2 English strings from engine/backend content (e.g. "Fonts that are not installed on the server ar") | catalogText Khmer lookup (re-check) |

## date-time-tools (5 tools)

| Tool | C | Overflow | Findings | Fixed |
| --- | --- | --- | --- | --- |
| add-subtract-time-calculator | 6 | 0 | 4 English option/label strings; 8 English strings from engine/backend content (e.g. "Minutes") | catalogText Khmer lookup (re-check) |
| countdown-target-calculator | 6 | 0 | 6 English option/label strings; 1 English strings from engine/backend content (e.g. "Asia/Phnom Penh") | catalogText Khmer lookup (re-check) |
| timezone-converter | 6 | 0 | 7 English option/label strings; 1 English strings from engine/backend content (e.g. "Asia/Phnom Penh") | catalogText Khmer lookup (re-check) |
| working-days-calculator | 6 | 0 | 10 English option/label strings; 1 English strings from engine/backend content (e.g. "Write YYYY-MM-DD at the start of each line. A"); select value clipped at 768 | catalogText Khmer lookup (re-check); select truncates with ellipsis (re-check) |
| world-clock-meeting-planner | 6 | 0 | 8 English option/label strings | catalogText Khmer lookup (re-check) |

## security-privacy-tools (5 tools)

| Tool | C | Overflow | Findings | Fixed |
| --- | --- | --- | --- | --- |
| aes-gcm-text-encryptor | 6 | 0 | 2 English option/label strings; 3 English strings from engine/backend content (e.g. "Encrypt") | catalogText Khmer lookup (re-check) |
| encrypted-file-vault | 6 | 0 | 1 English option/label strings; 1 English strings from engine/backend content (e.g. "Password") | catalogText Khmer lookup (re-check) |
| password-entropy-crack-time-calculator | 6 | 0 | 1 English option/label strings; 6 English strings from engine/backend content (e.g. "Offline, fast hash (GPU, 10 billion per secon") | catalogText Khmer lookup (re-check) |
| ssh-keypair-generator | 6 | 0 | 1 English option/label strings; 1 English strings from engine/backend content (e.g. "Comment") | catalogText Khmer lookup (re-check) |
| totp-2fa-authenticator-helper | 6 | 0 | 4 English option/label strings; 4 English strings from engine/backend content (e.g. "Digits"); select value clipped at 768 | catalogText Khmer lookup (re-check); select truncates with ellipsis (re-check) |

## calculator-tools (10 tools)

| Tool | C | Overflow | Findings | Fixed |
| --- | --- | --- | --- | --- |
| age-calculator | 6 | 0 | 4 English option/label strings | catalogText Khmer lookup (re-check) |
| bmi-calculator | 6 | 0 | 4 English option/label strings; 4 English strings from engine/backend content (e.g. "you are already in the healthy range"); select value clipped at 768 | catalogText Khmer lookup (re-check); select truncates with ellipsis (re-check) |
| compound-interest-calculator | 6 | 0 | 6 English option/label strings; 2 English strings from engine/backend content (e.g. "Monthly"); select value clipped at 768 | catalogText Khmer lookup (re-check); select truncates with ellipsis (re-check) |
| discount-calculator | 6 | 0 | 3 English option/label strings | catalogText Khmer lookup (re-check) |
| loan-emi-calculator | 6 | 0 | 6 English option/label strings; 2 English strings from engine/backend content (e.g. "Schedule") | catalogText Khmer lookup (re-check) |
| mortgage-calculator | 6 | 0 | 11 English option/label strings; select value clipped at 768 | catalogText Khmer lookup (re-check); select truncates with ellipsis (re-check) |
| percentage-calculator | 6 | 0 | 3 English option/label strings; select value clipped at 768 | catalogText Khmer lookup (re-check); select truncates with ellipsis (re-check) |
| sales-tax-vat-calculator | 6 | 0 | 3 English option/label strings; 1 English strings from engine/backend content (e.g. "Amount"); select value clipped at 768 | catalogText Khmer lookup (re-check); select truncates with ellipsis (re-check) |
| scientific-calculator | 6 | 0 | 1 English option/label strings; 2 English strings from engine/backend content (e.g. "Degrees") | catalogText Khmer lookup (re-check) |
| tip-bill-split-calculator | 6 | 0 | 4 English option/label strings | catalogText Khmer lookup (re-check) |

## unit-conversion-tools (8 tools)

| Tool | C | Overflow | Findings | Fixed |
| --- | --- | --- | --- | --- |
| area-converter | 6 | 0 | 5 English option/label strings; 13 English strings from engine/backend content (e.g. "Area"); select value clipped at 768 | catalogText Khmer lookup (re-check); select truncates with ellipsis (re-check) |
| css-typography-unit-converter | 6 | 0 | 12 English option/label strings; 13 English strings from engine/backend content (e.g. "Pixel"); select value clipped at 768 | catalogText Khmer lookup (re-check); select truncates with ellipsis (re-check) |
| data-storage-converter | 6 | 0 | 4 English option/label strings; 7 English strings from engine/backend content (e.g. "Mbit"); select value clipped at 768 | catalogText Khmer lookup (re-check); select truncates with ellipsis (re-check) |
| length-distance-converter | 6 | 0 | 3 English option/label strings; 17 English strings from engine/backend content (e.g. "Fathom"); select value clipped at 768 | catalogText Khmer lookup (re-check); select truncates with ellipsis (re-check) |
| speed-velocity-converter | 6 | 0 | 5 English option/label strings; 13 English strings from engine/backend content (e.g. "27.7777777778 metre per second (m/s)"); select value clipped at 768 | catalogText Khmer lookup (re-check); select truncates with ellipsis (re-check) |
| temperature-converter | 6 | 0 | 3 English option/label strings; 7 English strings from engine/backend content (e.g. "Significant digits: 12 · Show the value in ev"); select value clipped at 768 | catalogText Khmer lookup (re-check); select truncates with ellipsis (re-check) |
| volume-capacity-converter | 6 | 0 | 3 English option/label strings; 15 English strings from engine/backend content (e.g. "Imperial pint"); select value clipped at 768 | catalogText Khmer lookup (re-check); select truncates with ellipsis (re-check) |
| weight-mass-converter | 6 | 0 | 4 English option/label strings; 15 English strings from engine/backend content (e.g. "Microgram") | catalogText Khmer lookup (re-check) |

## audio-tools (8 tools)

| Tool | C | Overflow | Findings | Fixed |
| --- | --- | --- | --- | --- |
| audio-compressor-size-reducer | 6 | 0 | none | - |
| audio-format-converter | 6 | 0 | none | - |
| audio-merger-joiner | 6 | 0 | none | - |
| audio-noise-reduction-highpass-filter | 6 | 0 | none | - |
| audio-ringtone-maker | 6 | 0 | none | - |
| audio-speed-pitch-changer | 6 | 0 | none | - |
| audio-trimmer-cutter | 6 | 0 | none | - |
| audio-volume-normalizer-booster | 6 | 0 | none | - |

## qr-barcode-tools (6 tools)

| Tool | C | Overflow | Findings | Fixed |
| --- | --- | --- | --- | --- |
| barcode-generator | 6 | 0 | 4 English option/label strings; 3 English strings from engine/backend content (e.g. "PNG image · Width of the thinnest bar (pixels"); select value clipped at 768 | catalogText Khmer lookup (re-check); select truncates with ellipsis (re-check) |
| barcode-scanner | 6 | 0 | none | - |
| qr-code-scanner | 6 | 0 | 1 English option/label strings | catalogText Khmer lookup (re-check) |
| styled-qr-code-generator | 6 | 0 | 7 English option/label strings; 2 English strings from engine/backend content (e.g. "Logo size (% of the code): 20 · Size of each ") | catalogText Khmer lookup (re-check) |
| vcard-qr-generator | 6 | 0 | 7 English option/label strings; 9 English strings from engine/backend content (e.g. "Note") | catalogText Khmer lookup (re-check) |
| wifi-qr-generator | 6 | 0 | 5 English option/label strings; 3 English strings from engine/backend content (e.g. "Password"); select value clipped at 768 | catalogText Khmer lookup (re-check); select truncates with ellipsis (re-check) |

## developer-tools (23 tools)

| Tool | C | Overflow | Findings | Fixed |
| --- | --- | --- | --- | --- |
| base64-decoder | 6 | 0 | 1 English strings from engine/backend content (e.g. "Text · UTF-8 (any language)") | - |
| base64-encoder | 6 | 0 | 1 English option/label strings | catalogText Khmer lookup (re-check) |
| case-converter | 6 | 0 | 2 English strings from engine/backend content (e.g. "camelCase · Convert each line separately") | - |
| cron-expression-parser | 6 | 0 | 4 English option/label strings; 9 English strings from engine/backend content (e.g. "Every 15 minutes, between 09:00 and 17:59 on ") | catalogText Khmer lookup (re-check) |
| csv-to-json | 6 | 0 | 1 English option/label strings; 3 English strings from engine/backend content (e.g. "Siem Reap") | catalogText Khmer lookup (re-check) |
| hash-generator | 6 | 0 | 1 English option/label strings | catalogText Khmer lookup (re-check) |
| json-formatter | 6 | 0 | none | - |
| json-minifier | 6 | 0 | none | - |
| json-to-csv | 6 | 0 | 2 English option/label strings; 3 English strings from engine/backend content (e.g. "Comma ( , ) · Flatten nested objects into col") | catalogText Khmer lookup (re-check) |
| json-to-yaml | 6 | 0 | none | - |
| jwt-decoder | 6 | 0 | 1 English option/label strings; 4 English strings from engine/backend content (e.g. "Warnings") | catalogText Khmer lookup (re-check) |
| jwt-generator | 6 | 0 | 3 English strings from engine/backend content (e.g. "HS256 · Expires in (minutes): 60 · Add the is") | - |
| lorem-ipsum-generator | 6 | 0 | 2 English option/label strings; 4 English strings from engine/backend content (e.g. "Paragraphs · Plain text · Medium (4-7 sentenc") | catalogText Khmer lookup (re-check) |
| password-generator | 6 | 0 | 4 English option/label strings; 2 English strings from engine/backend content (e.g. "Random characters · Lowercase letters (a-z) ·") | catalogText Khmer lookup (re-check) |
| regex-tester | 6 | 0 | 1 English option/label strings; 3 English strings from engine/backend content (e.g. "Highlighted Matches") | catalogText Khmer lookup (re-check) |
| sql-formatter | 6 | 0 | 1 English strings from engine/backend content (e.g. "Detect automatically · UPPERCASE · 2 spaces") | - |
| text-diff-checker | 6 | 0 | 2 English option/label strings; 1 English strings from engine/backend content (e.g. "banana split") | catalogText Khmer lookup (re-check) |
| unix-timestamp-converter | 6 | 0 | 4 English option/label strings; 1 English strings from engine/backend content (e.g. "Unix timestamp in seconds"); select value clipped at 768 | catalogText Khmer lookup (re-check); select truncates with ellipsis (re-check) |
| url-decoder | 6 | 0 | 1 English option/label strings | catalogText Khmer lookup (re-check) |
| url-encoder | 6 | 0 | 2 English option/label strings | catalogText Khmer lookup (re-check) |
| uuid-generator | 6 | 0 | 2 English option/label strings; 1 English strings from engine/backend content (e.g. "Version") | catalogText Khmer lookup (re-check) |
| word-char-byte-counter | 6 | 0 | 16 English strings from engine/backend content (e.g. "Speaking Time Minutes") | - |
| yaml-to-json | 6 | 0 | none | - |

## json-tools (144 tools)

| Tool | C | Overflow | Findings | Fixed |
| --- | --- | --- | --- | --- |
| base64-to-json | 4 | 0 | none | - |
| bson-to-json | 4 | 0 | 1 English option/label strings | catalogText Khmer lookup (re-check) |
| env-to-json | 4 | 0 | none | - |
| excel-to-json | 4 | 0 | none | - |
| html-table-to-json | 4 | 0 | 1 English option/label strings; 5 English strings from engine/backend content (e.g. "Price") | catalogText Khmer lookup (re-check) |
| jmespath-tester | 4 | 0 | 1 English option/label strings | catalogText Khmer lookup (re-check) |
| json-anonymizer | 4 | 0 | 1 English option/label strings | catalogText Khmer lookup (re-check) |
| json-array-aggregator | 4 | 0 | none | - |
| json-array-counter | 4 | 0 | 2 English strings from engine/backend content (e.g. "Arrays found: 2") | - |
| json-array-filter | 4 | 0 | none | - |
| json-array-group-by | 4 | 0 | none | - |
| json-array-pagination | 4 | 0 | none | - |
| json-array-to-object | 4 | 0 | none | - |
| json-beautifier | 4 | 0 | none | - |
| json-canonicalizer | 4 | 0 | 1 English strings from engine/backend content (e.g. "JSON Canonicalizer") | - |
| json-case-converter | 4 | 0 | none | - |
| json-compare | 4 | 0 | 1 English option/label strings; 1 English strings from engine/backend content (e.g. "~ $.address.city: "Phnom Penh" -> "Siem Reap"") | catalogText Khmer lookup (re-check) |
| json-data-generator | 4 | 0 | 1 English option/label strings | catalogText Khmer lookup (re-check) |
| json-depth-calculator | 4 | 0 | 2 English strings from engine/backend content (e.g. "Maximum depth: 4") | - |
| json-diff | 4 | 0 | 1 English option/label strings; 2 English strings from engine/backend content (e.g. "~ $.skills[1]: "Spring Boot" -> "Next.js"") | catalogText Khmer lookup (re-check) |
| json-editor | 4 | 0 | none | - |
| json-escape | 4 | 0 | 2 English strings from engine/backend content (e.g. "Escape JSON") | - |
| json-expression-evaluator | 4 | 0 | 1 English strings from engine/backend content (e.g. "Expression") | - |
| json-filter | 4 | 0 | 1 English option/label strings | catalogText Khmer lookup (re-check) |
| json-flatten | 4 | 0 | none | - |
| json-graph-viewer | 4 | 0 | 1 English strings from engine/backend content (e.g. "Largest number of boxes: 300") | - |
| json-key-counter | 4 | 0 | 3 English strings from engine/backend content (e.g. "Total keys: 15") | - |
| json-key-extractor | 4 | 0 | none | - |
| json-key-renamer | 4 | 0 | 1 English option/label strings | catalogText Khmer lookup (re-check) |
| json-mask-sensitive-data | 4 | 0 | none | - |
| json-merge | 4 | 0 | 1 English option/label strings | catalogText Khmer lookup (re-check) |
| json-merge-patch | 4 | 0 | 1 English option/label strings; 1 English strings from engine/backend content (e.g. "JSON Merge Patch") | catalogText Khmer lookup (re-check) |
| json-object-to-array | 4 | 0 | none | - |
| json-parse | 4 | 0 | 1 English option/label strings; 1 English strings from engine/backend content (e.g. "JSON Parse") | catalogText Khmer lookup (re-check) |
| json-patch-apply | 4 | 0 | 1 English option/label strings | catalogText Khmer lookup (re-check) |
| json-patch-generator | 4 | 0 | 1 English option/label strings | catalogText Khmer lookup (re-check) |
| json-pointer-tester | 4 | 0 | 1 English option/label strings | catalogText Khmer lookup (re-check) |
| json-query-editor | 4 | 0 | 1 English strings from engine/backend content (e.g. "Query") | - |
| json-random-data-generator | 4 | 0 | none | - |
| json-redactor | 4 | 0 | 1 English option/label strings | catalogText Khmer lookup (re-check) |
| json-remove-duplicates | 4 | 0 | none | - |
| json-remove-empty-fields | 4 | 0 | none | - |
| json-remove-null-values | 4 | 0 | none | - |
| json-repair | 4 | 0 | 1 English option/label strings; 1 English strings from engine/backend content (e.g. "True") | catalogText Khmer lookup (re-check) |
| json-schema-compare | 4 | 0 | 2 English option/label strings; 1 English strings from engine/backend content (e.g. "! $.name: now required") | catalogText Khmer lookup (re-check) |
| json-schema-editor | 4 | 0 | 1 English option/label strings | catalogText Khmer lookup (re-check) |
| json-schema-faker | 4 | 0 | 1 English option/label strings | catalogText Khmer lookup (re-check) |
| json-schema-generator | 4 | 0 | none | - |
| json-schema-to-json | 4 | 0 | 1 English option/label strings | catalogText Khmer lookup (re-check) |
| json-schema-to-typescript | 4 | 0 | 1 English option/label strings; 1 English strings from engine/backend content (e.g. "Root") | catalogText Khmer lookup (re-check) |
| json-schema-validator | 4 | 0 | 1 English option/label strings; 3 English strings from engine/backend content (e.g. "Invalid: 2 problems found") | catalogText Khmer lookup (re-check) |
| json-schema-viewer | 4 | 0 | 1 English option/label strings | catalogText Khmer lookup (re-check) |
| json-search-replace | 4 | 0 | 1 English option/label strings; 1 English strings from engine/backend content (e.g. "Find") | catalogText Khmer lookup (re-check) |
| json-size-calculator | 4 | 0 | 1 English strings from engine/backend content (e.g. "Saved by minifying: 71 bytes") | - |
| json-sort-array | 4 | 0 | 1 English option/label strings | catalogText Khmer lookup (re-check) |
| json-sort-keys | 4 | 0 | none | - |
| json-split | 4 | 0 | 1 English strings from engine/backend content (e.g. "A list into parts of N items · Items in each ") | - |
| json-statistics | 4 | 0 | 6 English strings from engine/backend content (e.g. "Root type: object") | - |
| json-stringify | 4 | 0 | 1 English strings from engine/backend content (e.g. "JSON Stringify") | - |
| json-structure-analyzer | 4 | 0 | none | - |
| json-table-viewer | 4 | 0 | 2 English option/label strings; 3 English strings from engine/backend content (e.g. "Dara") | catalogText Khmer lookup (re-check) |
| json-to-angular-interface | 4 | 0 | 1 English strings from engine/backend content (e.g. "Item") | - |
| json-to-avro-schema | 4 | 0 | none | - |
| json-to-base64 | 4 | 0 | none | - |
| json-to-bson | 4 | 0 | 1 English strings from engine/backend content (e.g. "Bytes") | - |
| json-to-cpp | 4 | 0 | 3 English strings from engine/backend content (e.g. "// JSON keys: id, name, nameKh, active, balan") | - |
| json-to-csharp | 4 | 0 | 7 English strings from engine/backend content (e.g. "Collections") | - |
| json-to-curl | 4 | 0 | 1 English option/label strings | catalogText Khmer lookup (re-check) |
| json-to-dart | 4 | 0 | 2 English strings from engine/backend content (e.g. "String") | - |
| json-to-elixir | 4 | 0 | 1 English strings from engine/backend content (e.g. "Root") | - |
| json-to-env | 4 | 0 | 3 English strings from engine/backend content (e.g. "SKILLS_1="Spring Boot"") | - |
| json-to-excel | 4 | 0 | none | - |
| json-to-form-data | 4 | 0 | none | - |
| json-to-go | 4 | 0 | 2 English strings from engine/backend content (e.g. "Name") | - |
| json-to-graphql | 4 | 0 | 4 English strings from engine/backend content (e.g. "Boolean") | - |
| json-to-groovy | 4 | 0 | 6 English strings from engine/backend content (e.g. "Address") | - |
| json-to-haskell | 4 | 0 | 6 English strings from engine/backend content (e.g. "# LANGUAGE DeriveGeneric, OverloadedStrings #") | - |
| json-to-html-form | 4 | 0 | none | - |
| json-to-html-table | 4 | 0 | 1 English option/label strings; 3 English strings from engine/backend content (e.g. "Siem Reap") | catalogText Khmer lookup (re-check) |
| json-to-java | 4 | 0 | 2 English strings from engine/backend content (e.g. "List") | - |
| json-to-java-lombok | 4 | 0 | 2 English strings from engine/backend content (e.g. "List") | - |
| json-to-java-record | 4 | 0 | 2 English strings from engine/backend content (e.g. "List") | - |
| json-to-javascript | 4 | 0 | none | - |
| json-to-joi | 4 | 0 | none | - |
| json-to-jpa-entity | 4 | 0 | 4 English strings from engine/backend content (e.g. "Entity") | - |
| json-to-json-schema | 4 | 0 | none | - |
| json-to-json5 | 4 | 0 | 2 English strings from engine/backend content (e.g. "'Example User'") | - |
| json-to-jsonl | 4 | 0 | none | - |
| json-to-kotlin | 3 | 0 | 2 English strings from engine/backend content (e.g. "Long") | - |
| json-to-lua | 3 | 0 | none | - |
| json-to-markdown | 3 | 0 | 3 English strings from engine/backend content (e.g. "| 2 | Dara | Siem Reap | 7 | pen |") | - |
| json-to-messagepack | 3 | 0 | 1 English strings from engine/backend content (e.g. "Bytes") | - |
| json-to-mock-api-response | 3 | 0 | 1 English strings from engine/backend content (e.g. "HTTP status: 200 · { status, data } · Delay (") | - |
| json-to-mongodb-document | 3 | 0 | none | - |
| json-to-mongoose-schema | 3 | 0 | 3 English strings from engine/backend content (e.g. "Schema") | - |
| json-to-objective-c | 3 | 0 | 1 English strings from engine/backend content (e.g. "Root") | - |
| json-to-openapi | 3 | 0 | none | - |
| json-to-pdf | 3 | 0 | 1 English strings from engine/backend content (e.g. "Font size: 9") | - |
| json-to-perl | 3 | 0 | 1 English strings from engine/backend content (e.g. "'Example User'") | - |
| json-to-php | 3 | 0 | 2 English strings from engine/backend content (e.g. "Address") | - |
| json-to-prisma-schema | 3 | 0 | 4 English strings from engine/backend content (e.g. "Boolean") | - |
| json-to-properties | 3 | 0 | 3 English strings from engine/backend content (e.g. "name=Example User") | - |
| json-to-protobuf | 3 | 0 | 1 English strings from engine/backend content (e.g. "Root") | - |
| json-to-python | 3 | 0 | 4 English strings from engine/backend content (e.g. "List") | - |
| json-to-python-dataclass | 3 | 0 | 4 English strings from engine/backend content (e.g. "List") | - |
| json-to-python-pydantic | 3 | 0 | 4 English strings from engine/backend content (e.g. "List") | - |
| json-to-r | 3 | 0 | none | - |
| json-to-react-props | 3 | 0 | none | - |
| json-to-ruby | 3 | 0 | 2 English strings from engine/backend content (e.g. "Struct") | - |
| json-to-rust | 3 | 0 | 4 English strings from engine/backend content (e.g. "Deserialize") | - |
| json-to-scala | 3 | 0 | 5 English strings from engine/backend content (e.g. "Root") | - |
| json-to-spring-boot-dto | 3 | 0 | 1 English strings from engine/backend content (e.g. "List") | - |
| json-to-sql | 3 | 0 | 2 English strings from engine/backend content (e.g. "'Phnom Penh'") | - |
| json-to-sql-create-table | 3 | 0 | none | - |
| json-to-sql-insert | 3 | 0 | 2 English strings from engine/backend content (e.g. "'Phnom Penh'") | - |
| json-to-sql-update | 3 | 0 | 2 English strings from engine/backend content (e.g. "'Phnom Penh'") | - |
| json-to-swift | 3 | 0 | 5 English strings from engine/backend content (e.g. "Codable") | - |
| json-to-text | 3 | 0 | 3 English strings from engine/backend content (e.g. "city: Phnom Penh") | - |
| json-to-toml | 3 | 0 | none | - |
| json-to-tsv | 3 | 0 | 3 English strings from engine/backend content (e.g. "2	Dara	Siem Reap	7	pen") | - |
| json-to-typescript | 3 | 0 | 1 English strings from engine/backend content (e.g. "Root") | - |
| json-to-url-parameters | 3 | 0 | none | - |
| json-to-visual-basic | 3 | 0 | 11 English strings from engine/backend content (e.g. "Collections") | - |
| json-to-xml | 3 | 0 | 1 English strings from engine/backend content (e.g. "Example User") | - |
| json-to-yup | 3 | 0 | none | - |
| json-to-zod | 3 | 0 | none | - |
| json-tree-viewer | 3 | 0 | 1 English option/label strings; 3 English strings from engine/backend content (e.g. "Open levels: 6") | catalogText Khmer lookup (re-check) |
| json-unescape | 3 | 0 | 1 English option/label strings; 1 English strings from engine/backend content (e.g. "Unescape JSON") | catalogText Khmer lookup (re-check) |
| json-unflatten | 3 | 0 | none | - |
| json-validator | 4 | 0 | 1 English strings from engine/backend content (e.g. "Valid JSON") | - |
| json-value-extractor | 4 | 0 | none | - |
| json-viewer | 3 | 0 | 1 English option/label strings; 3 English strings from engine/backend content (e.g. "Example User") | catalogText Khmer lookup (re-check) |
| json5-to-json | 3 | 0 | none | - |
| jsonl-to-json | 3 | 0 | 1 English option/label strings | catalogText Khmer lookup (re-check) |
| jsonpath-tester | 3 | 0 | 1 English option/label strings | catalogText Khmer lookup (re-check) |
| markdown-table-to-json | 3 | 0 | 1 English option/label strings; 2 English strings from engine/backend content (e.g. "| Sok | Phnom Penh | 12.5 |") | catalogText Khmer lookup (re-check) |
| messagepack-to-json | 3 | 0 | 1 English option/label strings | catalogText Khmer lookup (re-check) |
| properties-to-json | 3 | 0 | none | - |
| sql-results-to-json | 3 | 0 | 1 English option/label strings | catalogText Khmer lookup (re-check) |
| text-to-json | 3 | 0 | 1 English strings from engine/backend content (e.g. "Text") | - |
| toml-to-json | 3 | 0 | none | - |
| tsv-to-json | 3 | 0 | 2 English strings from engine/backend content (e.g. "Sok	Phnom Penh	12.5") | - |
| url-parameters-to-json | 3 | 0 | 1 English option/label strings | catalogText Khmer lookup (re-check) |
| xml-to-json | 3 | 0 | 2 English strings from engine/backend content (e.g. "Khmer Cooking") | - |

## data-csv-tools (6 tools)

| Tool | C | Overflow | Findings | Fixed |
| --- | --- | --- | --- | --- |
| clean-csv-data | 6 | 0 | 1 English option/label strings; 7 English strings from engine/backend content (e.g. "Battambang") | catalogText Khmer lookup (re-check) |
| csv-to-sql-inserts | 6 | 0 | 3 English option/label strings; 20 English strings from engine/backend content (e.g. "'Siem Reap'") | catalogText Khmer lookup (re-check) |
| deduplicate-csv-rows | 6 | 0 | 3 English option/label strings; 13 English strings from engine/backend content (e.g. "Keep"); select value clipped at 768 | catalogText Khmer lookup (re-check); select truncates with ellipsis (re-check) |
| filter-csv-rows | 6 | 0 | 3 English option/label strings; 13 English strings from engine/backend content (e.g. "Vann Pich") | catalogText Khmer lookup (re-check) |
| sort-csv-rows | 6 | 0 | 4 English option/label strings; 13 English strings from engine/backend content (e.g. "Vann Pich"); select value clipped at 768 | catalogText Khmer lookup (re-check); select truncates with ellipsis (re-check) |
| split-csv-file | 6 | 0 | 4 English option/label strings; 9 English strings from engine/backend content (e.g. "Vann Pich"); select value clipped at 768 | catalogText Khmer lookup (re-check); select truncates with ellipsis (re-check) |

## color-tools (5 tools)

| Tool | C | Overflow | Findings | Fixed |
| --- | --- | --- | --- | --- |
| color-contrast-matrix-checker | 6 | 0 | 2 English option/label strings; 1 English strings from engine/backend content (e.g. "#FFFFFF on #111827 (17.74:1)"); low contrast: 1.4:1 r=1.4; 2.31:1 r=2.3 | catalogText Khmer lookup (re-check) |
| color-harmony-generator | 6 | 0 | 4 English option/label strings; 2 English strings from engine/backend content (e.g. "Base hue"); select value clipped at 768 | catalogText Khmer lookup (re-check); select truncates with ellipsis (re-check) |
| color-picker-inspector | 6 | 0 | 2 English option/label strings | catalogText Khmer lookup (re-check) |
| css-gradient-generator | 6 | 0 | 7 English option/label strings; 2 English strings from engine/backend content (e.g. "2 to 12 lines. A line like #FF0000 40% puts t") | catalogText Khmer lookup (re-check) |
| tints-and-shades-generator | 6 | 0 | 5 English option/label strings; 1 English strings from engine/backend content (e.g. "A tint mixes the colour with white and a shad") | catalogText Khmer lookup (re-check) |

## text-tools (8 tools)

| Tool | C | Overflow | Findings | Fixed |
| --- | --- | --- | --- | --- |
| compare-lists | 6 | 0 | 2 English option/label strings; 3 English strings from engine/backend content (e.g. "Only in list B (2):"); select value clipped at 768 | catalogText Khmer lookup (re-check); select truncates with ellipsis (re-check) |
| extract-emails | 6 | 0 | 2 English strings from engine/backend content (e.g. "Remove duplicates · Keep the order found · On") | - |
| extract-urls | 6 | 0 | 2 English strings from engine/backend content (e.g. "Remove duplicates · Keep the order found · On") | - |
| find-and-replace-text | 6 | 0 | 2 English option/label strings; 5 English strings from engine/backend content (e.g. "Match") | catalogText Khmer lookup (re-check) |
| remove-empty-lines | 6 | 0 | 6 English strings from engine/backend content (e.g. "Second line") | - |
| remove-extra-spaces | 6 | 0 | 4 English strings from engine/backend content (e.g. "Second line with a tab.") | - |
| remove-line-breaks | 6 | 0 | 3 English strings from engine/backend content (e.g. "My own text:  |") | - |
| word-frequency-counter | 6 | 0 | 2 English strings from engine/backend content (e.g. "Text") | - |

## image-tools (16 tools)

| Tool | C | Overflow | Findings | Fixed |
| --- | --- | --- | --- | --- |
| compress-image | 6 | 0 | none | - |
| crop-image | 6 | 0 | none | - |
| heic-to-jpg | 6 | 0 | none | - |
| ico-converter | 6 | 0 | none | - |
| image-collage-maker | 6 | 0 | none | - |
| image-editor | 6 | 0 | none | - |
| jpg-to-png | 6 | 0 | none | - |
| jpg-to-webp | 6 | 0 | none | - |
| png-to-jpg | 6 | 0 | none | - |
| png-to-webp | 6 | 0 | none | - |
| resize-image | 6 | 0 | none | - |
| strip-image-metadata | 6 | 0 | none | - |
| svg-to-png | 6 | 0 | none | - |
| watermark-image | 6 | 0 | none | - |
| webp-to-jpg | 6 | 0 | none | - |
| webp-to-png | 6 | 0 | none | - |

## file-archive-tools (7 tools)

| Tool | C | Overflow | Findings | Fixed |
| --- | --- | --- | --- | --- |
| create-zip-archive | 6 | 0 | 1 English strings from engine/backend content (e.g. "Name of the ZIP (without .zip): archive · Bal") | - |
| csv-to-excel | 6 | 0 | 1 English strings from engine/backend content (e.g. "Detect automatically · Detect automatically ·") | - |
| excel-to-csv | 6 | 0 | none | - |
| extract-zip-archive | 6 | 0 | 1 English option/label strings | catalogText Khmer lookup (re-check) |
| file-checksum-verifier | 6 | 0 | 2 English option/label strings | catalogText Khmer lookup (re-check) |
| file-hash-generator | 6 | 0 | none | - |
| zip-inspector | 6 | 0 | 1 English strings from engine/backend content (e.g. "How many entries to list: 200") | - |

## document-office-tools (8 tools)

| Tool | C | Overflow | Findings | Fixed |
| --- | --- | --- | --- | --- |
| merge-excel-workbooks | 6 | 0 | 1 English strings from engine/backend content (e.g. "Keep every sheet (one sheet per original) · T") | - |
| merge-word-documents | 6 | 0 | 1 English strings from engine/backend content (e.g. "Start each document on a new page · Calibri ·") | - |
| powerpoint-to-images | 6 | 0 | 1 English strings from engine/backend content (e.g. "PNG (sharp) · Resolution (DPI): 110 · First s") | - |
| remove-office-metadata | 6 | 0 | none | - |
| split-excel-sheets | 6 | 0 | 1 English option/label strings | catalogText Khmer lookup (re-check) |
| word-to-html | 6 | 0 | 1 English strings from engine/backend content (e.g. "Make a complete web page (not just the body) ") | - |
| word-to-markdown | 6 | 0 | none | - |
| word-to-txt | 6 | 0 | 1 English strings from engine/backend content (e.g. "Include tables · Keep a blank line between pa") | - |

## video-tools (10 tools)

| Tool | C | Overflow | Findings | Fixed |
| --- | --- | --- | --- | --- |
| video-compressor-target-size | 6 | 0 | none | - |
| video-format-converter | 6 | 0 | none | - |
| video-merger-concatenator | 6 | 0 | none | - |
| video-mute-remove-audio | 6 | 0 | none | - |
| video-resizer-aspect-ratio-cropper | 6 | 0 | none | - |
| video-rotate-flip-editor | 6 | 0 | none | - |
| video-speed-changer | 6 | 0 | none | - |
| video-to-audio-extractor | 6 | 0 | none | - |
| video-to-gif-converter | 6 | 0 | none | - |
| video-trimmer-cutter | 6 | 0 | none | - |

## Totals

Tools in table: 291. With English option/label text now covered by catalogText: 123. With English text remaining from engine/backend content (not editable here): 163. Select clipping fixed: 22. Overflow: 0. Console-error tools: 0.

## Fixes made (frontend)

1. PDF catalog labels, hints, drop prompts, select choices, watermark styles: render-side Khmer lookup (`src/i18n/catalog-text.ts`, `catalogText` keys in `en.json` and `kh.json`) used by `pdf-options-panel`, `pdf-option-multi-select` and `pdf-workspace`. `src/tools/**` was not touched.
2. All other tools: `src/workspace/lib/localize-detail.ts` fills missing Khmer label, help, placeholder and choice text of every option field (about 1,000 strings), applied once in `ToolWorkspace`. A catalog `*Kh` value always wins over the lookup.
3. `components/ui/select.tsx`: the select trigger clipped long values (22 tools at 768 wide); it now truncates with an ellipsis, keeps the chevron from shrinking and adds a gap.
4. Unit test `src/i18n/__tests__/catalog-text.test.ts` fails if a PDF catalog string has no Khmer text.

## Not fixed here (report)

- English text that comes from tool engines (unit names in converters, result sentences, regex/JWT/BMI notes), in `src/tools/**` and `src/lib/**`: owned by the other agent.
- English FAQ and "About this tool" text from the backend seed, including option names inside Khmer guide sentences ("សូមមើលការកំណត់ (Position, ...)"): `backend/seed-history/catalog/tool-content-seed.json`.
- Image editor at 768 wide: the 4th tab in the right pane is cut at the edge (it scrolls; no scroll hint).
- Sample data kept in English on purpose (names, emails, file extensions, JSON keys).

## Re-check after rebuild

All tools listed with "re-check" in the Fixed column (option/label text and select clipping). Quick set: add-page-numbers, watermark-pdf, compress-pdf, area-converter, working-days-calculator, timezone-converter, css-gradient-generator, compare-lists, sort-csv-rows, barcode-generator, wifi-qr-generator, unix-timestamp-converter.
