# Migration checklist (shared, update as work lands)

Legend: `[ ]` not started, `[~]` new UI built, `[x]` new UI + tested in browser (desktop/tablet/phone, EN/KH, light/dark).

Status notes (2026-12-23):
- Headless sweep: all 291 client tools load in the shared workspace at desktop and phone width with no console errors. That proves "opens and renders", not that every option and result was exercised, so a tool is `[x]` only where a family agent also checked it in the browser; the rest stay `[~]`.
- Platform items are `[~]` where the code and its automated tests exist (backend module + tests, frontend hooks + tests) but the whole flow has not been walked through in the browser; they are not `[x]` until it has.
- Cleanup: the worker service, `processing_jobs` table (V55), job endpoints, `ResultPanel`, `ClientToolWorkspace`, `BatchPdfTool`, `ui-registry` and the frontend `limits` state are removed. Still open: old `seed-history` JSON files (history only), the `legacy` flag in `ToolScreen` (kept until the screen tests that assert on it are updated), and the engine/catalog files that were ported from the worker keep "matches the former worker" comments on purpose (golden parity tests).

## Platform and cross-cutting

- [~] Wave 0: workspace platform (shell, panels, options popover, focus mode, mobile sheet, state, share link, history, recent, send-to-tool)
- [~] Tool usage tracking: backend module, V54 migration, public track endpoint (dedupe, guests+users, no private data)
- [~] Tool usage logs CRUD (body-based) + stats endpoints
- [~] Admin portal: Tool Usage Logs management + real dashboard stats
- [~] Popular / trending tools from real usage
- [~] Favorites, recent tools, result history, remembered options/layout
- [~] Cleanup: remove worker service, jobs module, engine registry, stale seeds, unused endpoints and dependencies
- [~] Dependency upgrades (frontend ranges updated; full browser verification still open)
- [ ] Final verification: all 292 tools in browser, all test suites, builds, logs

## Wave 1: data-csv-tools (6)

- [~] `clean-csv-data` Clean CSV Data
- [~] `deduplicate-csv-rows` Remove Duplicate CSV Rows
- [~] `filter-csv-rows` Filter CSV Rows
- [~] `sort-csv-rows` Sort CSV Rows
- [~] `split-csv-file` Split CSV File
- [~] `csv-to-sql-inserts` CSV to SQL INSERT

## Wave 1: developer-tools (24)

- [~] `json-formatter` JSON Formatter
- [~] `json-minifier` JSON Minifier
- [~] `json-to-yaml` JSON to YAML
- [~] `yaml-to-json` YAML to JSON
- [~] `json-to-csv` JSON to CSV
- [~] `csv-to-json` CSV to JSON
- [~] `sql-formatter` SQL Formatter
- [~] `base64-encoder` Base64 Encoder
- [~] `base64-decoder` Base64 Decoder
- [~] `url-encoder` URL Encoder
- [~] `url-decoder` URL Decoder
- [x] `jwt-decoder` JWT Decoder
- [~] `hash-generator` Hash Generator
- [~] `jwt-generator` JWT Generator
- [x] `uuid-generator` UUID Generator
- [~] `password-generator` Password Generator
- [x] `regex-tester` Regex Tester
- [~] `text-diff-checker` Text Diff Checker
- [~] `case-converter` Case Converter
- [~] `word-char-byte-counter` Word, Character and Byte Counter
- [~] `lorem-ipsum-generator` Lorem Ipsum Generator
- [~] `unix-timestamp-converter` Unix Timestamp Converter
- [~] `cron-expression-parser` Cron Expression Parser
- [~] `free-api` Free REST API Playground (Docs and Playground checked at desktop and phone, EN/KH, light/dark; not tablet, signed-in key flows or admin panel)

## Wave 1: json-tools (144)

- [x] `json-to-typescript` JSON to TypeScript
- [~] `json-to-javascript` JSON to JavaScript
- [x] `json-to-java` JSON to Java
- [~] `json-to-python` JSON to Python
- [~] `json-to-go` JSON to Go
- [~] `json-to-kotlin` JSON to Kotlin
- [~] `json-to-dart` JSON to Dart
- [~] `json-to-csharp` JSON to C#
- [~] `json-to-cpp` JSON to C++
- [~] `json-to-php` JSON to PHP
- [~] `json-to-swift` JSON to Swift
- [~] `json-to-rust` JSON to Rust
- [~] `json-to-ruby` JSON to Ruby
- [~] `json-to-scala` JSON to Scala
- [~] `json-to-objective-c` JSON to Objective-C
- [~] `json-to-groovy` JSON to Groovy
- [~] `json-to-lua` JSON to Lua
- [~] `json-to-perl` JSON to Perl
- [~] `json-to-r` JSON to R
- [~] `json-to-elixir` JSON to Elixir
- [~] `json-to-haskell` JSON to Haskell
- [~] `json-to-visual-basic` JSON to Visual Basic
- [~] `json-to-xml` JSON to XML
- [~] `xml-to-json` XML to JSON
- [~] `json-to-excel` JSON to Excel
- [~] `excel-to-json` Excel to JSON
- [~] `json-to-html-table` JSON to HTML Table
- [~] `html-table-to-json` HTML Table to JSON
- [~] `json-to-markdown` JSON to Markdown
- [~] `markdown-table-to-json` Markdown Table to JSON
- [~] `json-to-toml` JSON to TOML
- [~] `toml-to-json` TOML to JSON
- [~] `json-to-bson` JSON to BSON
- [x] `bson-to-json` BSON to JSON
- [~] `json-to-jsonl` JSON to JSONL
- [~] `jsonl-to-json` JSONL to JSON
- [~] `json-to-base64` JSON to Base64
- [~] `base64-to-json` Base64 to JSON
- [~] `json-to-url-parameters` JSON to URL Parameters
- [~] `url-parameters-to-json` URL Parameters to JSON
- [~] `json-to-properties` JSON to Properties
- [~] `properties-to-json` Properties to JSON
- [~] `json-to-env` JSON to ENV
- [~] `env-to-json` ENV to JSON
- [~] `json-to-sql` JSON to SQL
- [~] `sql-results-to-json` SQL Results to JSON
- [x] `json-to-pdf` JSON to PDF
- [~] `json-to-text` JSON to Text
- [~] `text-to-json` Text to JSON
- [~] `json-to-tsv` JSON to TSV
- [~] `tsv-to-json` TSV to JSON
- [~] `json-to-json5` JSON to JSON5
- [~] `json5-to-json` JSON5 to JSON
- [~] `json-to-messagepack` JSON to MessagePack
- [~] `messagepack-to-json` MessagePack to JSON
- [~] `json-beautifier` JSON Beautifier
- [~] `json-editor` JSON Editor
- [~] `json-validator` JSON Validator
- [x] `json-viewer` JSON Viewer
- [~] `json-tree-viewer` JSON Tree Viewer
- [x] `json-table-viewer` JSON Table Viewer
- [x] `json-graph-viewer` JSON Graph Viewer
- [~] `json-compare` JSON Compare
- [x] `json-diff` JSON Diff
- [~] `json-repair` JSON Repair
- [~] `json-escape` JSON Escape
- [~] `json-unescape` JSON Unescape
- [~] `json-stringify` JSON Stringify
- [~] `json-parse` JSON Parse
- [~] `json-sort-keys` JSON Sort Keys
- [~] `json-sort-array` JSON Sort Array
- [~] `json-remove-duplicates` JSON Remove Duplicates
- [~] `json-remove-null-values` JSON Remove Null Values
- [~] `json-remove-empty-fields` JSON Remove Empty Fields
- [~] `json-merge` JSON Merge
- [~] `json-split` JSON Split
- [~] `json-flatten` JSON Flatten
- [~] `json-unflatten` JSON Unflatten
- [~] `json-search-replace` JSON Search and Replace
- [~] `json-key-renamer` JSON Key Renamer
- [~] `json-case-converter` JSON Case Converter
- [~] `json-size-calculator` JSON Size Calculator
- [~] `json-mask-sensitive-data` JSON Mask Sensitive Data
- [~] `json-random-data-generator` JSON Random Data Generator
- [~] `json-filter` JSON Filter
- [~] `json-key-extractor` JSON Key Extractor
- [~] `json-value-extractor` JSON Value Extractor
- [~] `json-array-to-object` JSON Array to Object
- [~] `json-object-to-array` JSON Object to Array
- [~] `json-structure-analyzer` JSON Structure Analyzer
- [~] `json-statistics` JSON Statistics
- [~] `json-key-counter` JSON Key Counter
- [~] `json-array-counter` JSON Array Counter
- [~] `json-depth-calculator` JSON Depth Calculator
- [~] `json-to-json-schema` JSON to JSON Schema
- [~] `json-schema-generator` JSON Schema Generator
- [~] `json-schema-to-json` JSON Schema to JSON
- [x] `json-schema-validator` JSON Schema Validator
- [~] `json-schema-faker` JSON Schema Faker
- [~] `json-schema-editor` JSON Schema Editor
- [~] `json-schema-viewer` JSON Schema Viewer
- [~] `json-schema-compare` JSON Schema Compare
- [~] `json-to-zod` JSON to Zod
- [~] `json-to-yup` JSON to Yup
- [~] `json-to-joi` JSON to Joi
- [~] `json-to-openapi` JSON to OpenAPI
- [~] `json-to-graphql` JSON to GraphQL
- [~] `json-to-protobuf` JSON to Protobuf
- [~] `json-to-avro-schema` JSON to Avro Schema
- [~] `json-to-mongoose-schema` JSON to Mongoose Schema
- [~] `json-to-prisma-schema` JSON to Prisma Schema
- [~] `json-to-spring-boot-dto` JSON to Spring Boot DTO
- [~] `json-to-jpa-entity` JSON to JPA Entity
- [~] `json-to-java-lombok` JSON to Java Lombok
- [~] `json-to-java-record` JSON to Java Record
- [~] `json-to-react-props` JSON to React Props
- [~] `json-to-angular-interface` JSON to Angular Interface
- [~] `json-to-python-pydantic` JSON to Python Pydantic
- [~] `json-to-python-dataclass` JSON to Python Dataclass
- [~] `json-to-sql-create-table` JSON to SQL CREATE TABLE
- [~] `json-to-sql-insert` JSON to SQL INSERT
- [~] `json-to-sql-update` JSON to SQL UPDATE
- [~] `json-to-mongodb-document` JSON to MongoDB Document
- [~] `json-to-mock-api-response` JSON to Mock API Response
- [~] `json-to-curl` JSON to cURL
- [~] `json-to-form-data` JSON to Form Data
- [~] `json-to-html-form` JSON to HTML Form
- [~] `json-schema-to-typescript` JSON Schema to TypeScript
- [~] `jsonpath-tester` JSONPath Tester
- [~] `jmespath-tester` JMESPath Tester
- [~] `json-pointer-tester` JSON Pointer Tester
- [~] `json-patch-generator` JSON Patch Generator
- [~] `json-patch-apply` JSON Patch Apply
- [~] `json-merge-patch` JSON Merge Patch
- [~] `json-query-editor` JSON Query Editor
- [~] `json-expression-evaluator` JSON Expression Evaluator
- [~] `json-data-generator` JSON Data Generator
- [~] `json-redactor` JSON Redactor
- [~] `json-anonymizer` JSON Anonymizer
- [~] `json-canonicalizer` JSON Canonicalizer
- [~] `json-array-pagination` JSON Array Pagination
- [~] `json-array-group-by` JSON Array Group By
- [~] `json-array-filter` JSON Array Filter
- [~] `json-array-aggregator` JSON Array Aggregator

## Wave 1: security-privacy-tools (5)

- [~] `aes-gcm-text-encryptor` AES-GCM Text Encryptor
- [~] `encrypted-file-vault` Encrypted File Vault
- [~] `ssh-keypair-generator` SSH Key Pair Generator
- [~] `totp-2fa-authenticator-helper` TOTP 2FA Authenticator Helper
- [~] `password-entropy-crack-time-calculator` Password Entropy & Crack Time Calculator

## Wave 1: text-tools (8)

- [~] `remove-extra-spaces` Remove Extra Spaces
- [~] `remove-line-breaks` Remove Line Breaks
- [~] `remove-empty-lines` Remove Empty Lines
- [~] `find-and-replace-text` Find and Replace Text
- [~] `compare-lists` Compare Two Lists
- [~] `extract-emails` Extract Email Addresses
- [~] `extract-urls` Extract URLs
- [~] `word-frequency-counter` Word Frequency Counter

## Wave 2: calculator-tools (10)

- [~] `scientific-calculator` Scientific Calculator
- [~] `percentage-calculator` Percentage Calculator
- [~] `loan-emi-calculator` Loan EMI Calculator
- [~] `mortgage-calculator` Mortgage Calculator
- [~] `compound-interest-calculator` Compound Interest Calculator
- [~] `discount-calculator` Discount Calculator
- [~] `sales-tax-vat-calculator` Sales Tax & VAT Calculator
- [~] `tip-bill-split-calculator` Tip & Bill Split Calculator
- [~] `age-calculator` Age Calculator
- [~] `bmi-calculator` BMI Calculator

## Wave 2: color-tools (5)

- [~] `color-picker-inspector` Color Picker & Inspector
- [~] `color-harmony-generator` Color Harmony Generator
- [~] `tints-and-shades-generator` Tints & Shades Generator
- [~] `css-gradient-generator` CSS Gradient Generator
- [~] `color-contrast-matrix-checker` Color Contrast Matrix Checker

## Wave 2: date-time-tools (5)

- [~] `timezone-converter` Timezone Converter
- [~] `world-clock-meeting-planner` World Clock Meeting Planner
- [~] `add-subtract-time-calculator` Add / Subtract Time Calculator
- [~] `working-days-calculator` Working Days Calculator
- [~] `countdown-target-calculator` Countdown to a Date Calculator

## Wave 2: qr-barcode-tools (6)

- [~] `styled-qr-code-generator` Styled QR Code Generator
- [~] `wifi-qr-generator` Wi-Fi QR Code Generator
- [~] `vcard-qr-generator` vCard Contact QR Code Generator
- [~] `qr-code-scanner` QR Code Scanner
- [~] `barcode-generator` Barcode Generator
- [~] `barcode-scanner` Barcode Scanner

## Wave 2: unit-conversion-tools (8)

- [~] `length-distance-converter` Length & Distance Converter
- [~] `weight-mass-converter` Weight & Mass Converter
- [~] `temperature-converter` Temperature Converter
- [~] `area-converter` Area Converter
- [~] `volume-capacity-converter` Volume & Capacity Converter
- [~] `speed-velocity-converter` Speed & Velocity Converter
- [~] `data-storage-converter` Data Storage Converter
- [~] `css-typography-unit-converter` CSS & Typography Unit Converter

## Wave 3: document-office-tools (8)

- [x] `word-to-txt` Word to TXT
- [x] `word-to-html` Word to HTML
- [x] `word-to-markdown` Word to Markdown
- [x] `merge-word-documents` Merge Word Documents
- [x] `merge-excel-workbooks` Merge Excel Workbooks
- [x] `split-excel-sheets` Split Excel Sheets
- [x] `powerpoint-to-images` PowerPoint to Images
- [x] `remove-office-metadata` Remove Office Metadata

## Wave 3: file-archive-tools (7)

- [x] `create-zip-archive` Create ZIP Archive
- [x] `extract-zip-archive` Extract ZIP Archive
- [x] `zip-inspector` ZIP Inspector
- [x] `csv-to-excel` CSV to Excel
- [x] `excel-to-csv` Excel to CSV
- [x] `file-hash-generator` File Hash Generator
- [x] `file-checksum-verifier` File Checksum Verifier

## Wave 3: pdf-tools (22)

- [x] `pdf-to-word` PDF to Word
- [x] `pdf-to-excel` PDF to Excel
- [x] `pdf-to-powerpoint` PDF to PowerPoint
- [x] `pdf-to-jpg` PDF to JPG
- [x] `pdf-to-png` PDF to PNG
- [x] `word-to-pdf` Word to PDF
- [x] `excel-to-pdf` Excel to PDF
- [x] `powerpoint-to-pdf` PowerPoint to PDF
- [x] `jpg-to-pdf` JPG to PDF
- [x] `png-to-pdf` PNG to PDF
- [x] `merge-pdf` Merge PDF
- [x] `split-pdf` Split PDF
- [x] `delete-pdf-pages` Remove PDF Pages
- [x] `extract-pdf-pages` Extract PDF Pages
- [x] `rearrange-pdf-pages` Rearrange PDF Pages
- [x] `rotate-pdf` Rotate PDF
- [x] `add-page-numbers` Add Page Numbers
- [x] `watermark-pdf` Add Watermark
- [x] `protect-pdf` Protect PDF with Password
- [x] `unlock-pdf` Unlock PDF
- [x] `compress-pdf` Compress PDF
- [x] `sign-pdf` Sign PDF

## Wave 4: image-tools (16)

- [~] `jpg-to-png` JPG to PNG
- [~] `png-to-jpg` PNG to JPG
- [~] `webp-to-png` WebP to PNG
- [~] `png-to-webp` PNG to WebP
- [~] `webp-to-jpg` WebP to JPG
- [~] `jpg-to-webp` JPG to WebP
- [~] `heic-to-jpg` HEIC to JPG
- [~] `svg-to-png` SVG to PNG
- [~] `ico-converter` ICO Converter
- [~] `compress-image` Compress Image
- [~] `resize-image` Resize Image
- [~] `crop-image` Crop Image
- [~] `image-editor` Image Editor & Filters
- [~] `watermark-image` Watermark Image
- [~] `image-collage-maker` Image Collage Maker
- [~] `strip-image-metadata` Strip Image Metadata

## Wave 5: audio-tools (8)

- [~] `audio-format-converter` Audio Format Converter
- [~] `audio-trimmer-cutter` Audio Trimmer & Cutter
- [~] `audio-merger-joiner` Audio Merger & Joiner
- [~] `audio-compressor-size-reducer` Audio Compressor & Size Reducer
- [~] `audio-volume-normalizer-booster` Audio Volume Normalizer & Booster
- [~] `audio-speed-pitch-changer` Audio Speed & Pitch Changer
- [~] `audio-ringtone-maker` Ringtone Maker
- [~] `audio-noise-reduction-highpass-filter` Audio Noise Reduction & Filter

## Wave 5: video-tools (10)

- [~] `video-format-converter` Video Format Converter
- [~] `video-compressor-target-size` Video Compressor & Target Size
- [~] `video-trimmer-cutter` Video Trimmer & Cutter
- [~] `video-merger-concatenator` Video Merger & Concatenator
- [~] `video-resizer-aspect-ratio-cropper` Video Resizer & Aspect Ratio Cropper
- [~] `video-to-audio-extractor` Video to Audio Extractor
- [~] `video-mute-remove-audio` Video Mute & Remove Audio
- [~] `video-to-gif-converter` Video to GIF Converter
- [~] `video-speed-changer` Video Speed Changer
- [~] `video-rotate-flip-editor` Video Rotate & Flip Editor
