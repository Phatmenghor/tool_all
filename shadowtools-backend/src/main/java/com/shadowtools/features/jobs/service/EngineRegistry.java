package com.shadowtools.features.jobs.service;

import com.shadowtools.exception.BusinessException;
import org.springframework.stereotype.Component;

import java.util.Collections;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;

/**
 * Security-critical compiled registry of allowed processing engine codes (PDF and Image tools).
 * Database values are identifiers only; unknown engine codes are rejected at save time and execution time.
 */
@Component
public class EngineRegistry {

    public enum Family {
        CONVERSION, MERGE_SPLIT, COMPRESSION, EDITING, SECURITY, EXTRACTION, COMPARISON, SIGNATURE, OCR, FORMS, PRODUCTIVITY, ADVANCED, INFO, AI, IMAGE, DEV, TEXT, FILE, OFFICE, DATA, QR, CALC, TIME, UNIT, RANDOM, COLOR, FONT, GIF, SEO, PRIVACY, CHART, SOCIAL, ACCOUNTING, BUSINESS, PRINTING, PROJECT, EDUCATION, GEO, REAL_ESTATE, SCIENCE, HEALTH, COOKING, AUDIO, VIDEO, DB, SYSADMIN, API, EMAIL, HOME, PROMPT, LEGAL
            }

    public record EngineSpec(String code, Family family, String workerSlug, boolean requiresLibreOffice) {}

    private static final Map<String, EngineSpec> ENGINES;

    static {
        Map<String, EngineSpec> m = new LinkedHashMap<>();

        // Convert from PDF (12)
        for (String c : List.of(
                "pdf-to-word", "pdf-to-excel", "pdf-to-powerpoint", "pdf-to-png", "pdf-to-jpg", "pdf-to-webp", "pdf-to-html", "pdf-to-txt",
                "pdf-to-csv", "pdf-to-markdown", "pdf-to-json", "pdf-to-pdfa"
        )) reg(m, c, Family.CONVERSION, false);

        // Convert to PDF (11)
        for (String c : List.of(
                "jpg-to-pdf", "png-to-pdf", "webp-to-pdf", "tiff-to-pdf", "svg-to-pdf", "html-to-pdf", "text-to-pdf", "markdown-to-pdf"
        )) reg(m, c, Family.CONVERSION, false);
        for (String c : List.of(
                "word-to-pdf", "excel-to-pdf", "powerpoint-to-pdf"
        )) reg(m, c, Family.CONVERSION, true);

        // Organize & pages (11)
        for (String c : List.of(
                "merge-pdf", "split-pdf", "rotate-pdf", "extract-pdf-pages", "delete-pdf-pages", "rearrange-pdf-pages", "reverse-pdf-pages",
                "crop-pdf", "resize-pdf-pages", "add-page-numbers", "add-headers-and-footers", "split-pdf-by-file-size", "split-pdf-by-page-count"
        )) reg(m, c, Family.MERGE_SPLIT, false);

        // Edit & watermark (4)
        for (String c : List.of(
                "add-text-to-pdf", "add-images-to-pdf", "remove-watermark", "watermark-pdf"
        )) reg(m, c, Family.EDITING, false);

        // Security (3)
        for (String c : List.of(
                "unlock-pdf", "protect-pdf", "redact-pdf"
        )) reg(m, c, Family.SECURITY, false);

        // Optimize (5)
        for (String c : List.of(
                "compress-pdf", "convert-pdf-to-grayscale", "flatten-pdf", "repair-pdf", "remove-pdf-metadata"
        )) reg(m, c, Family.COMPRESSION, false);

        // OCR (1)
        for (String c : List.of(
                "ocr-pdf"
        )) reg(m, c, Family.OCR, false);

        // Forms (2)
        for (String c : List.of(
                "fill-pdf-forms", "flatten-pdf-forms"
        )) reg(m, c, Family.FORMS, false);

        // Signatures (2)
        for (String c : List.of(
                "sign-pdf", "verify-pdf-signature"
        )) reg(m, c, Family.SIGNATURE, false);

        // Extract (3)
        for (String c : List.of(
                "extract-pdf-text", "extract-pdf-images", "extract-pdf-tables"
        )) reg(m, c, Family.EXTRACTION, false);

        // Compare (1)
        for (String c : List.of(
                "pdf-comparison"
        )) reg(m, c, Family.COMPARISON, false);

        // Print layouts (2)
        for (String c : List.of(
                "pdf-booklet-maker", "n-up-pdf"
        )) reg(m, c, Family.ADVANCED, false);

        // Metadata (2)
        for (String c : List.of(
                "pdf-metadata-viewer", "pdf-metadata-editor"
        )) reg(m, c, Family.INFO, false);


        // ───────── Image Tools (60) — worker engines in shadowtools-worker/app/tools/image_*.py ─────────
        // Convert images (20)
        for (String c : List.of(
                "jpg-to-png", "png-to-jpg", "webp-to-png", "png-to-webp", "webp-to-jpg",
                "jpg-to-webp", "bmp-to-png", "bmp-to-jpg", "tiff-to-png", "tiff-to-jpg",
                "gif-to-png", "gif-to-jpg", "heic-to-jpg", "heic-to-png", "svg-to-png",
                "svg-to-jpg", "ico-converter", "ico-to-png", "image-to-base64", "base64-to-image"
        )) reg(m, c, Family.IMAGE, false);

        // Compress & optimize images (5)
        for (String c : List.of(
                "compress-image", "compress-jpg", "compress-png", "compress-webp", "optimize-image-for-web"
        )) reg(m, c, Family.IMAGE, false);

        // Resize, crop & geometry (11)
        for (String c : List.of(
                "resize-image", "bulk-resize-images", "crop-image", "aspect-ratio-cropper", "rotate-image",
                "flip-image", "auto-orient-image", "straighten-image", "add-image-border", "pad-image-to-square",
                "trim-image-whitespace"
        )) reg(m, c, Family.IMAGE, false);

        // Colour, filters & effects (12)
        for (String c : List.of(
                "grayscale-image", "black-and-white-image", "invert-image-colors", "sepia-filter", "blur-image",
                "sharpen-image", "adjust-brightness-contrast", "adjust-saturation-hue", "gamma-correction", "pixelate-image",
                "vignette-filter", "duotone-filter"
        )) reg(m, c, Family.IMAGE, false);

        // Text, watermark & privacy (5)
        for (String c : List.of(
                "watermark-image", "add-text-to-image", "blur-image-region", "strip-image-metadata", "image-metadata-viewer"
        )) reg(m, c, Family.IMAGE, false);

        // Combine, split & export (7)
        for (String c : List.of(
                "merge-images", "image-collage-maker", "split-image-grid", "round-image-corners", "change-image-dpi",
                "favicon-generator", "color-palette-extractor"
        )) reg(m, c, Family.IMAGE, false);

        // Developer Tools - Data formats (16)
        for (String c : List.of(
                "json-formatter", "json-minifier", "json-schema-validator", "json-to-yaml", "yaml-to-json", "json-to-csv", "csv-to-json",
                "json-to-xml", "xml-to-json", "json-to-toml", "toml-to-json", "json-to-typescript", "xml-formatter", "yaml-formatter",
                "sql-formatter", "env-to-json"
        )) reg(m, c, Family.DEV, false);

        // Developer Tools - Encoding & decoding (12)
        for (String c : List.of(
                "base64-encoder", "base64-decoder", "url-encoder", "url-decoder", "html-entity-encoder", "html-entity-decoder", "jwt-decoder",
                "jwt-generator", "unicode-escape-converter", "hex-text-converter", "binary-text-converter", "json-escape-unescape"
        )) reg(m, c, Family.DEV, false);

        // Developer Tools - Security & crypto (10)
        for (String c : List.of(
                "hash-generator", "hmac-generator", "uuid-generator", "ulid-generator", "password-generator", "password-strength-analyzer",
                "basic-auth-header-generator", "rsa-keypair-generator", "x509-certificate-decoder", "chmod-calculator"
        )) reg(m, c, Family.DEV, false);

        // Developer Tools - Text, regex & code (12)
        for (String c : List.of(
                "regex-tester", "text-diff-checker", "json-diff-checker", "case-converter", "slug-generator", "lorem-ipsum-generator",
                "line-sorter-deduplicator", "word-char-byte-counter", "curl-to-fetch-converter", "cron-expression-parser", "semver-comparator",
                "ascii-table-generator"
        )) reg(m, c, Family.DEV, false);

        // Developer Tools - Web & design (10)
        for (String c : List.of(
                "markdown-to-html", "html-to-markdown", "html-minifier", "css-minifier", "js-minifier", "color-converter", "wcag-contrast-checker",
                "meta-tag-generator", "svg-optimizer", "qr-code-generator"
        )) reg(m, c, Family.DEV, false);

        // Developer Tools - Time, network & reference (8)
        for (String c : List.of(
                "unix-timestamp-converter", "url-parser", "query-string-to-json", "subnet-cidr-calculator", "number-base-converter",
                "http-status-code-lookup", "mime-type-lookup", "user-agent-parser"
        )) reg(m, c, Family.DEV, false);

        // Text Tools - Clean, format and whitespace (8)
        for (String c : List.of(
                "remove-extra-spaces", "remove-line-breaks", "add-line-breaks", "remove-empty-lines", "strip-punctuation-symbols",
                "normalize-unicode-text", "find-and-replace-text", "indent-unindent-text"
        )) reg(m, c, Family.TEXT, false);

        // Text Tools - Line operations, lists and tables (8)
        for (String c : List.of(
                "reverse-text", "shuffle-lines", "add-line-numbers", "add-prefix-suffix-lines", "filter-lines", "extract-column-from-text",
                "join-split-text", "compare-lists"
        )) reg(m, c, Family.TEXT, false);

        // Text Tools - Extract and analyze (7)
        for (String c : List.of(
                "extract-emails", "extract-urls", "extract-phone-numbers", "extract-numbers", "extract-hashtags-mentions", "word-frequency-counter",
                "text-readability-analyzer"
        )) reg(m, c, Family.TEXT, false);

        // Text Tools - Transform, fun and generators (7)
        for (String c : List.of(
                "text-repeater", "fancy-unicode-text", "upside-down-text", "morse-code-converter", "rot13-caesar-cipher", "nato-phonetic-converter",
                "random-text-picker"
        )) reg(m, c, Family.TEXT, false);

        // File & Archive Tools - Archives and compression (9)
        for (String c : List.of(
                "create-zip-archive", "extract-zip-archive", "zip-inspector", "create-tar-gz-archive", "extract-tar-gz-archive",
                "gzip-compress-file", "gzip-decompress-file", "zip-to-tar-gz", "tar-gz-to-zip"
        )) reg(m, c, Family.FILE, false);

        // File & Archive Tools - Spreadsheets and tabular files (6)
        for (String c : List.of(
                "csv-to-excel", "excel-to-csv", "excel-to-json", "json-file-to-excel", "csv-delimiter-converter",
                "merge-csv-files"
        )) reg(m, c, Family.FILE, false);

        // File & Archive Tools - Inspection, checksums and comparison (6)
        for (String c : List.of(
                "file-hash-generator", "file-checksum-verifier", "file-type-detector", "file-size-analyzer", "compare-two-files",
                "hex-file-viewer"
        )) reg(m, c, Family.FILE, false);

        // File & Archive Tools - Chunking, encoding and utilities (7)
        for (String c : List.of(
                "split-file-into-chunks", "merge-file-chunks", "file-to-base64", "base64-file-decoder", "line-ending-converter",
                "file-encoding-converter", "sqlite-db-inspector"
        )) reg(m, c, Family.FILE, false);

        // Document & Office Tools - Word, RTF and ODT (12)
        for (String c : List.of(
                "word-to-txt", "word-to-html", "word-to-markdown", "txt-to-word",
                "markdown-to-word", "html-to-word", "merge-word-documents", "extract-images-from-word"
        )) reg(m, c, Family.OFFICE, false);

        // Document & Office Tools - Word, RTF and ODT (12) (needs LibreOffice)
        for (String c : List.of(
                "word-to-rtf", "word-to-odt", "odt-to-word", "rtf-to-word"
        )) reg(m, c, Family.OFFICE, true);

        // Document & Office Tools - Inspection and text (3)
        for (String c : List.of(
                "rtf-to-txt", "odt-to-txt", "word-inspector"
        )) reg(m, c, Family.OFFICE, false);

        // Document & Office Tools - Excel and Calc (10)
        for (String c : List.of(
                "merge-excel-workbooks", "split-excel-sheets", "excel-to-html", "excel-to-markdown",
                "clean-excel-whitespace", "remove-duplicate-excel-rows", "excel-formula-to-values", "excel-sheet-inspector"
        )) reg(m, c, Family.OFFICE, false);

        // Document & Office Tools - Excel and Calc (10) (needs LibreOffice)
        for (String c : List.of(
                "excel-to-ods", "ods-to-excel"
        )) reg(m, c, Family.OFFICE, true);

        // Document & Office Tools - PowerPoint and Impress (8)
        for (String c : List.of(
                "powerpoint-to-txt", "images-to-powerpoint", "extract-images-from-powerpoint", "merge-powerpoint-presentations",
                "powerpoint-inspector"
        )) reg(m, c, Family.OFFICE, false);

        // Document & Office Tools - PowerPoint and Impress (8) (needs LibreOffice)
        for (String c : List.of(
                "powerpoint-to-images", "powerpoint-to-odp", "odp-to-powerpoint"
        )) reg(m, c, Family.OFFICE, true);

        // Document & Office Tools - Privacy (1)
        for (String c : List.of(
                "remove-office-metadata"
        )) reg(m, c, Family.OFFICE, false);

        // Data & CSV Tools - Cleaning and preparation (7)
        for (String c : List.of(
                "clean-csv-data",
                "deduplicate-csv-rows",
                "fill-missing-csv-values",
                "filter-csv-rows",
                "sort-csv-rows",
                "select-reorder-csv-columns",
                "split-csv-file"
        )) reg(m, c, Family.DATA, false);

        // Data & CSV Tools - Reshaping, joins and aggregation (5)
        for (String c : List.of(
                "transpose-csv",
                "pivot-csv-table",
                "unpivot-csv-table",
                "join-csv-files",
                "group-aggregate-csv"
        )) reg(m, c, Family.DATA, false);

        // Data & CSV Tools - Profiling, validation, comparison and privacy (4)
        for (String c : List.of(
                "csv-profiler-summary",
                "validate-csv-structure",
                "compare-csv-files",
                "anonymize-csv-columns"
        )) reg(m, c, Family.DATA, false);

        // Data & CSV Tools - SQL, NDJSON, Markdown, HTML and mock data (8)
        for (String c : List.of(
                "csv-to-sql-inserts",
                "csv-to-markdown-table",
                "csv-to-html-table",
                "csv-to-ndjson",
                "ndjson-to-csv",
                "json-to-ndjson",
                "ndjson-to-json",
                "generate-mock-csv-data"
        )) reg(m, c, Family.DATA, false);

        // QR & Barcode Tools - QR code generators (10)
        for (String c : List.of(
                "wifi-qr-generator",
                "vcard-qr-generator",
                "email-qr-generator",
                "sms-qr-generator",
                "phone-qr-generator",
                "geo-location-qr-generator",
                "calendar-event-qr-generator",
                "whatsapp-qr-generator",
                "styled-qr-code-generator",
                "bulk-qr-code-generator"
        )) reg(m, c, Family.QR, false);

        // QR & Barcode Tools - 1D barcode generators (6)
        for (String c : List.of(
                "barcode-generator",
                "ean13-barcode-generator",
                "upca-barcode-generator",
                "code128-barcode-generator",
                "isbn-barcode-generator",
                "bulk-barcode-generator"
        )) reg(m, c, Family.QR, false);

        // QR & Barcode Tools - Scanning and check digits (4)
        for (String c : List.of(
                "qr-code-scanner",
                "barcode-scanner",
                "qr-from-pdf-scanner",
                "barcode-check-digit-validator"
        )) reg(m, c, Family.QR, false);

        // QR & Barcode Tools - Printable label sheets (2)
        for (String c : List.of(
                "qr-label-sheet-generator",
                "barcode-label-sheet-generator"
        )) reg(m, c, Family.QR, false);

        // Calculator Tools - Maths (6)
        for (String c : List.of(
                "scientific-calculator",
                "percentage-calculator",
                "fraction-ratio-calculator",
                "average-statistics-calculator",
                "prime-gcd-lcm-calculator",
                "quadratic-equation-solver"
        )) reg(m, c, Family.CALC, false);

        // Calculator Tools - Money (10)
        for (String c : List.of(
                "loan-emi-calculator",
                "mortgage-calculator",
                "compound-interest-calculator",
                "simple-interest-calculator",
                "roi-investment-calculator",
                "profit-margin-markup-calculator",
                "discount-calculator",
                "sales-tax-vat-calculator",
                "tip-bill-split-calculator",
                "salary-hourly-converter"
        )) reg(m, c, Family.CALC, false);

        // Calculator Tools - Dates, time and school (4)
        for (String c : List.of(
                "age-calculator",
                "date-difference-calculator",
                "time-duration-calculator",
                "gpa-grade-calculator"
        )) reg(m, c, Family.CALC, false);

        // Calculator Tools - Health, everyday, units and shapes (8)
        for (String c : List.of(
                "bmi-calculator",
                "bmr-calorie-calculator",
                "body-fat-calculator",
                "unit-converter",
                "fuel-trip-cost-calculator",
                "electricity-cost-calculator",
                "geometry-area-volume-calculator",
                "random-number-generator"
        )) reg(m, c, Family.CALC, false);

        // Date & Time Tools (20)
        for (String c : List.of(
                "timezone-converter",
                "world-clock-meeting-planner",
                "utc-iso8601-converter",
                "dst-transition-checker",
                "military-time-converter",
                "add-subtract-time-calculator",
                "working-days-calculator",
                "countdown-target-calculator",
                "recurring-dates-generator",
                "pay-period-schedule-generator",
                "week-number-calculator",
                "quarter-fiscal-year-calculator",
                "leap-year-checker",
                "monthly-calendar-generator",
                "yearly-calendar-generator",
                "day-of-week-finder",
                "moon-phase-calculator",
                "sunrise-sunset-calculator",
                "roman-numeral-date-converter",
                "time-unit-converter"
        )) reg(m, c, Family.TIME, false);
        for (String c : List.of(
                "time-zone-difference-calculator",
                "business-hours-checker",
                "epoch-batch-converter",
                "date-format-converter",
                "period-progress-calculator",
                "sleep-cycle-bedtime-calculator",
                "work-schedule-block-builder",
                "chronological-date-sorter",
                "zodiac-birthstone-finder",
                "solstice-equinox-finder"
        )) reg(m, c, Family.TIME, false);

        for (String c : List.of(
                "length-distance-converter",
                "weight-mass-converter",
                "temperature-converter",
                "area-converter",
                "volume-capacity-converter",
                "speed-velocity-converter",
                "angle-converter",
                "pressure-converter",
                "energy-work-converter",
                "power-converter",
                "force-converter",
                "torque-converter",
                "density-converter",
                "flow-rate-converter",
                "frequency-converter",
                "fuel-economy-converter",
                "data-storage-converter",
                "data-transfer-rate-converter",
                "css-typography-unit-converter",
                "resolution-dpi-ppi-converter",
                "electrical-unit-converter",
                "luminance-illuminance-converter",
                "sound-decibel-converter",
                "radiation-dose-converter",
                "cooking-measurement-converter",
                "clothing-shoe-size-converter",
                "paper-size-converter",
                "metric-si-prefix-converter"
        )) reg(m, c, Family.UNIT, false);

        for (String c : List.of(
                "guid-generator",
                "nanoid-generator",
                "api-key-secret-generator",
                "passphrase-generator",
                "pin-code-generator",
                "mac-address-generator",
                "username-generator",
                "random-name-generator",
                "fake-profile-generator",
                "random-email-address-generator",
                "random-company-brand-name-generator",
                "random-address-generator",
                "dice-roller",
                "coin-flip-simulator",
                "lottery-number-generator",
                "playing-card-shuffler-drawer",
                "random-team-generator",
                "spin-wheel-decision-maker",
                "bingo-card-generator",
                "random-color-generator",
                "random-ip-address-generator",
                "random-date-time-generator",
                "random-string-generator",
                "random-word-generator",
                "random-hex-bytes-generator",
                "weighted-random-selector"
        )) reg(m, c, Family.RANDOM, false);
        for (String c : List.of(
                "color-harmony-generator",
                "tints-and-shades-generator",
                "color-blindness-simulator",
                "accessible-text-color-finder",
                "css-named-color-lookup",
                "brand-palette-export-generator",
                "color-contrast-matrix-checker",
                "color-mixer-blender",
                "color-inverter-complement",
                "color-brightness-saturation-adjuster",
                "color-temperature-kelvin-converter",
                "alpha-rgba-to-hex-flattener",
                "css-gradient-generator",
                "gradient-midpoint-steps-generator",
                "css-mesh-gradient-generator",
                "color-swatch-card-generator",
                "color-picker-inspector",
                "oklch-oklab-color-converter",
                "lab-lch-color-converter",
                "hsv-hsb-color-converter",
                "cmyk-ink-coverage-calculator",
                "color-difference-delta-e-calculator"
        )) reg(m, c, Family.COLOR, false);

        for (String c : List.of(
                "font-pairing-recommender",
                "font-specimen-waterfall-generator",
                "font-glyph-sheet-generator",
                "typography-scale-generator",
                "fluid-typography-clamp-calculator",
                "line-height-measure-calculator",
                "variable-font-css-previewer",
                "css-font-face-rule-generator",
                "system-font-stack-generator",
                "google-fonts-import-snippet-generator",
                "css-text-shadow-stroke-generator",
                "css-gradient-text-effects-generator",
                "opentype-feature-settings-builder",
                "font-unicode-range-generator",
                "font-metadata-license-inspector",
                "font-metrics-baseline-analyzer",
                "font-glyph-unicode-coverage-checker",
                "font-file-converter",
                "font-subsetter",
                "font-base64-data-uri-encoder",
                "font-size-contrast-readability-checker",
                "kerning-tracking-letter-spacing-calculator"
        )) reg(m, c, Family.FONT, false);

// XK-REG-BEGIN
        for (String c : List.of(
                "gif-maker-from-images",
                "animated-webp-maker",
                "gif-optimizer-compressor",
                "gif-resizer-cropper",
                "gif-frame-extractor",
                "gif-speed-fps-changer",
                "gif-reverse-boomerang-maker",
                "gif-rotate-flip-editor",
                "gif-loop-delay-editor",
                "gif-to-sprite-sheet",
                "sprite-sheet-to-gif",
                "gif-text-watermark-overlay",
                "gif-color-palette-reducer",
                "animated-loading-spinner-generator",
                "animated-text-banner-gif-maker",
                "gif-metadata-frame-inspector",
                "gif-background-remover",
                "gif-crop-circle-rounded",
                "gif-border-frame-adder",
                "apng-to-gif-converter"
        )) reg(m, c, Family.GIF, false);
        for (String c : List.of(
                "xml-sitemap-generator",
                "xml-sitemap-validator",
                "robots-txt-generator",
                "robots-txt-path-tester",
                "open-graph-twitter-card-generator",
                "json-ld-schema-generator",
                "serp-snippet-pixel-previewer",
                "keyword-density-ngram-analyzer",
                "canonical-hreflang-tag-generator",
                "html-heading-structure-auditor",
                "html-link-extractor-auditor",
                "html-image-alt-auditor",
                "redirect-rules-generator",
                "utm-campaign-url-builder",
                "security-txt-generator",
                "ads-txt-app-ads-generator",
                "http-security-headers-checker",
                "cookie-set-cookie-parser",
                "manifest-webmanifest-generator",
                "rss-atom-feed-generator"
        )) reg(m, c, Family.SEO, false);
        for (String c : List.of(
                "aes-gcm-text-encryptor",
                "encrypted-file-vault",
                "pbkdf2-scrypt-password-hasher",
                "ssh-keypair-generator",
                "ssh-public-key-inspector",
                "csr-generator-decoder",
                "totp-2fa-authenticator-helper",
                "csp-header-builder",
                "cors-policy-header-generator",
                "pii-secret-redactor",
                "api-key-leak-scanner",
                "sri-subresource-integrity-generator",
                "pem-der-certificate-converter",
                "password-entropy-crack-time-calculator",
                "hkdf-key-derivation-tool",
                "fernet-token-encryptor-decryptor",
                "ed25519-x25519-keypair-generator",
                "jwt-signature-verifier",
                "random-recovery-codes-generator",
                "zero-width-steganography-detector"
        )) reg(m, c, Family.PRIVACY, false);
        for (String c : List.of(
                "bar-chart-generator",
                "line-area-chart-generator",
                "pie-donut-chart-generator",
                "scatter-bubble-plot-generator",
                "histogram-distribution-chart",
                "box-whisker-plot-generator",
                "radar-spider-chart-generator",
                "heatmap-matrix-chart-generator",
                "funnel-chart-generator",
                "gauge-kpi-meter-generator",
                "gantt-timeline-chart-generator",
                "sparkline-svg-generator",
                "kpi-summary-card-generator",
                "csv-quick-chart-recommender",
                "waterfall-chart-generator",
                "treemap-chart-generator",
                "stacked-area-100-chart-generator",
                "candlestick-ohlc-chart-generator",
                "dot-plot-lollipop-chart-generator",
                "word-cloud-frequency-svg-generator"
        )) reg(m, c, Family.CHART, false);
        for (String c : List.of(
                "social-post-image-resizer",
                "social-carousel-image-splitter",
                "instagram-grid-splitter",
                "youtube-thumbnail-safe-zone-previewer",
                "social-bio-caption-formatter",
                "social-character-truncation-checker",
                "hashtag-cleaner-grouper",
                "social-thread-splitter",
                "youtube-chapter-timestamp-formatter",
                "social-handle-availability-formatter",
                "podcast-episode-show-notes-formatter",
                "link-in-bio-static-html-generator",
                "og-social-share-preview-card-maker",
                "social-engagement-rate-calculator",
                "social-poll-question-card-maker",
                "youtube-title-description-previewer",
                "tiktok-reel-safe-zone-overlay",
                "linkedin-post-hook-formatter",
                "whatsapp-telegram-link-generator",
                "social-content-calendar-csv-generator"
        )) reg(m, c, Family.SOCIAL, false);
        for (String c : List.of(
                "pdf-invoice-generator",
                "pdf-receipt-generator",
                "credit-note-pdf-generator",
                "expense-ledger-csv-summarizer",
                "asset-depreciation-calculator",
                "accounts-receivable-aging-analyzer",
                "break-even-unit-economics-calculator",
                "net-to-gross-tax-reverse-calculator",
                "payroll-deduction-net-pay-calculator",
                "commission-tiered-payout-calculator",
                "cash-flow-runway-burn-rate-calculator",
                "bank-reconciliation-matcher",
                "double-entry-journal-validator",
                "petty-cash-voucher-pdf-generator",
                "balance-sheet-summary-generator",
                "profit-loss-income-statement-pdf",
                "loan-amortization-schedule-csv",
                "vat-gst-return-summary-calculator",
                "currency-exchange-gain-loss-calculator",
                "retained-earnings-statement-calculator"
        )) reg(m, c, Family.ACCOUNTING, false);
        for (String c : List.of(
                "quotation-estimate-pdf-generator",
                "purchase-order-pdf-generator",
                "packing-slip-pdf-generator",
                "sku-batch-code-generator",
                "inventory-reorder-eoq-calculator",
                "abc-inventory-classifier",
                "marketplace-fee-profit-calculator",
                "shipping-dimensional-weight-calculator",
                "unit-price-comparator",
                "tiered-bulk-discount-table-generator",
                "customer-ltv-cac-payback-calculator",
                "subscription-mrr-arr-churn-calculator",
                "shopping-budget-split-planner",
                "warranty-return-policy-generator",
                "proforma-invoice-pdf-generator",
                "delivery-note-challan-pdf-generator",
                "safety-stock-service-level-calculator",
                "dropshipping-landed-cost-calculator",
                "bundle-pricing-margin-calculator",
                "customer-churn-cohort-retention-calculator"
        )) reg(m, c, Family.BUSINESS, false);
        for (String c : List.of(
                "id-passport-photo-sheet-maker",
                "address-shipping-label-sheet-pdf",
                "scan-cleanup-whiteboard-enhancer",
                "scan-auto-deskew-straightener",
                "poster-tiling-page-splitter",
                "print-bleed-crop-marks-pdf",
                "print-dpi-resolution-checker",
                "flashcard-printable-grid-pdf",
                "name-badge-tent-card-pdf",
                "printable-graph-lined-dot-grid-pdf",
                "duplex-page-order-calculator",
                "ink-toner-coverage-estimator",
                "business-card-sheet-pdf-maker",
                "photo-contact-sheet-pdf-maker",
                "poster-banner-margin-calculator",
                "paper-weight-gsm-caliper-converter",
                "envelope-address-layout-pdf",
                "receipt-thermal-58mm-80mm-preview",
                "book-spine-width-calculator",
                "mirror-flip-iron-on-print-pdf"
        )) reg(m, c, Family.PRINTING, false);
        for (String c : List.of(
                "timesheet-billable-hours-generator",
                "project-milestone-deadline-planner",
                "sprint-velocity-capacity-planner",
                "raci-responsibility-matrix-builder",
                "pert-three-point-estimator",
                "meeting-agenda-minutes-formatter",
                "eisenhower-task-prioritizer",
                "habit-tracker-printable-pdf",
                "daily-weekly-planner-pdf",
                "okr-goal-progress-calculator",
                "checklist-markdown-to-printable-pdf",
                "team-standup-report-formatter",
                "risk-matrix-score-calculator",
                "decision-weighted-scoring-matrix",
                "pomodoro-session-log-calculator",
                "kanban-wip-limit-throughput-calculator",
                "meeting-cost-calculator",
                "story-point-velocity-forecaster",
                "retrospective-action-board-formatter",
                "swot-analysis-matrix-pdf"
        )) reg(m, c, Family.PROJECT, false);
        for (String c : List.of(
                "citation-reference-generator",
                "bibtex-formatter-converter",
                "quiz-exam-randomizer-pdf",
                "anki-flashcard-csv-tsv-builder",
                "study-schedule-exam-planner",
                "weighted-final-grade-needed-calculator",
                "reading-time-comprehension-planner",
                "ats-resume-cv-pdf-builder",
                "cover-letter-generator",
                "work-experience-tenure-calculator",
                "job-application-tracker-csv-builder",
                "star-interview-answer-builder",
                "printable-survey-questionnaire-pdf",
                "html-feedback-form-generator",
                "certificate-of-completion-pdf-maker",
                "rubric-grading-sheet-generator",
                "lesson-plan-template-pdf-generator",
                "attendance-sheet-printable-pdf",
                "word-bank-matching-worksheet-pdf",
                "salary-negotiation-counter-offer-calculator"
        )) reg(m, c, Family.EDUCATION, false);
        for (String c : List.of(
                "coordinate-format-converter",
                "geodesic-distance-bearing-calculator",
                "gps-polygon-area-perimeter-calculator",
                "geographic-midpoint-bounding-box",
                "destination-point-bearing-calculator",
                "gpx-kml-geojson-converter",
                "gpx-track-stats-analyzer",
                "geojson-validator-simplifier",
                "magnetic-sun-azimuth-solar-noon-helper",
                "great-circle-flight-path-points",
                "antipode-point-calculator",
                "batch-coordinate-parser-cleaner",
                "geohash-encoder-decoder",
                "country-capital-timezone-lookup",
                "sunrise-sunset-golden-hour-calculator",
                "map-scale-ground-distance-calculator",
                "elevation-slope-grade-calculator",
                "geojson-bounding-box-centroid-extractor",
                "nautical-knots-distance-eta-calculator",
                "dms-batch-coordinate-validator"
        )) reg(m, c, Family.GEO, false);
        for (String c : List.of(
                "rental-yield-cap-rate-calculator",
                "property-cash-flow-roi-calculator",
                "rent-vs-buy-comparison-calculator",
                "mortgage-refinance-break-even-calculator",
                "extra-mortgage-payment-payoff-calculator",
                "home-affordability-dti-calculator",
                "land-floor-price-per-area-calculator",
                "house-flip-arv-mao-calculator",
                "commercial-nnn-lease-escalator-calculator",
                "security-deposit-prorated-rent-calculator",
                "closing-cost-transfer-tax-estimator",
                "room-square-footage-paint-flooring-estimator",
                "brrrr-strategy-calculator",
                "airbnb-short-term-rental-calculator",
                "property-management-fee-calculator",
                "hoa-condo-special-assessment-splitter",
                "home-equity-heloc-calculator",
                "earnest-money-escrow-timeline-helper",
                "concrete-tile-drywall-material-estimator",
                "lease-renewal-rent-increase-calculator"
        )) reg(m, c, Family.REAL_ESTATE, false);
        for (String c : List.of(
                "ohms-law-electrical-power-calculator",
                "resistor-color-code-smd-decoder",
                "voltage-divider-led-resistor-calculator",
                "rc-rl-lc-filter-frequency-calculator",
                "wire-gauge-awg-voltage-drop-calculator",
                "battery-runtime-solar-sizing-calculator",
                "capacitor-series-parallel-reactance-calculator",
                "decibel-rf-link-budget-calculator",
                "physics-kinematics-projectile-calculator",
                "ideal-gas-law-calculator",
                "molar-mass-formula-parser",
                "chemistry-molarity-dilution-calculator",
                "ph-poh-buffer-henderson-calculator",
                "radioactive-half-life-decay-calculator",
                "gear-ratio-pulley-rpm-torque-calculator",
                "fluid-reynolds-pipe-flow-calculator",
                "transformer-turns-ratio-calculator",
                "three-phase-power-factor-correction-calculator",
                "torque-horsepower-rpm-calculator",
                "stoichiometry-limiting-reactant-calculator"
        )) reg(m, c, Family.SCIENCE, false);
        for (String c : List.of(
                "macro-nutrient-split-calculator",
                "running-pace-split-race-predictor",
                "heart-rate-training-zones-calculator",
                "one-rep-max-strength-calculator",
                "daily-water-hydration-calculator",
                "ideal-body-weight-lean-mass-calculator",
                "waist-to-hip-height-ratio-calculator",
                "vo2-max-fitness-estimator",
                "calories-burned-activity-calculator",
                "pregnancy-due-date-trimester-calculator",
                "sleep-debt-caffeine-half-life-calculator",
                "blood-pressure-map-pp-classifier",
                "tdee-daily-calorie-goal-calculator",
                "protein-intake-goal-calculator",
                "cycling-power-watts-ftp-zones-calculator",
                "swim-pace-css-split-calculator",
                "blood-alcohol-bac-estimator",
                "body-surface-area-bsa-calculator",
                "target-steps-distance-calories-converter",
                "sleep-efficiency-schedule-analyzer"
        )) reg(m, c, Family.HEALTH, false);
        for (String c : List.of(
                "recipe-serving-scaler",
                "bakers-percentage-dough-calculator",
                "baking-pan-size-converter",
                "sourdough-hydration-levain-calculator",
                "coffee-brew-ratio-calculator",
                "pizza-dough-ball-calculator",
                "meat-roast-cooking-time-calculator",
                "brine-cure-salt-ratio-calculator",
                "ingredient-substitution-finder",
                "recipe-cost-per-serving-calculator",
                "food-nutrition-macro-per-serving-calculator",
                "oven-convection-air-fryer-converter",
                "yeast-fresh-active-instant-converter",
                "butter-oil-cup-stick-gram-converter",
                "sugar-sweetener-conversion-calculator",
                "pasta-rice-dry-to-cooked-calculator",
                "cocktail-batch-party-scaler",
                "pressure-cooker-slow-cooker-converter",
                "freezing-thawing-time-calculator",
                "meal-prep-grocery-list-aggregator"
        )) reg(m, c, Family.COOKING, false);
        for (String c : List.of(
                "audio-format-converter",
                "audio-trimmer-cutter",
                "audio-merger-joiner",
                "audio-compressor-size-reducer",
                "audio-volume-normalizer-booster",
                "audio-speed-pitch-changer",
                "audio-reverse-loop-maker",
                "audio-silence-trimmer-splitter",
                "audio-fade-in-out-editor",
                "audio-channel-mono-stereo-converter",
                "audio-ringtone-maker",
                "audio-waveform-spectrogram-image-generator",
                "audio-metadata-tag-editor",
                "audio-inspector-ffprobe",
                "audio-noise-reduction-highpass-filter",
                "audio-bass-treble-equalizer",
                "audio-stereo-panner-balance",
                "audio-vocal-karaoke-reducer",
                "audio-split-into-equal-segments",
                "audio-mix-voiceover-background"
        )) reg(m, c, Family.AUDIO, false);
        for (String c : List.of(
                "video-format-converter",
                "video-compressor-target-size",
                "video-trimmer-cutter",
                "video-merger-concatenator",
                "video-resizer-aspect-ratio-cropper",
                "video-to-audio-extractor",
                "video-mute-remove-audio",
                "video-replace-add-audio-track",
                "video-to-gif-converter",
                "video-frame-thumbnail-extractor",
                "video-speed-changer",
                "video-rotate-flip-editor",
                "video-watermark-text-overlay",
                "video-metadata-inspector-stripper",
                "video-crop-dimensions",
                "video-loop-boomerang-maker",
                "video-reverse-clip",
                "video-fade-in-out-editor",
                "video-brightness-contrast-filter",
                "video-grayscale-sepia-filter",
                "video-blur-pixelate-filter",
                "video-fps-frame-rate-changer",
                "video-burn-srt-subtitles",
                "video-split-into-equal-segments",
                "video-image-slideshow-maker"
        )) reg(m, c, Family.VIDEO, false);
        for (String c : List.of(
                "sqlite-readonly-query-runner",
                "sql-create-table-ddl-builder",
                "sqlite-table-exporter",
                "json-csv-to-sql-ddl-inserts",
                "sql-minifier-compressor",
                "sql-ddl-to-mermaid-erd",
                "db-connection-string-builder-parser",
                "sql-explain-plan-formatter",
                "redis-memory-ttl-estimator",
                "mongodb-query-aggregation-builder",
                "sqlite-schema-diff-comparator",
                "sql-mock-seed-data-generator",
                "sql-dialect-converter",
                "sql-index-advisor-checker",
                "sql-in-clause-list-formatter",
                "db-backup-restore-command-builder",
                "database-storage-size-estimator",
                "jsonb-path-query-tester",
                "sql-insert-to-json-csv-converter",
                "sql-static-safety-lint-checker"
        )) reg(m, c, Family.DB, false);
        for (String c : List.of(
                "dockerfile-linter-best-practices",
                "docker-compose-validator-mapper",
                "nginx-server-block-generator",
                "apache-htaccess-rule-generator",
                "systemd-service-timer-generator",
                "cron-next-runs-systemd-converter",
                "kubernetes-yaml-manifest-generator",
                "env-diff-example-sanitizer",
                "nginx-apache-access-log-analyzer",
                "linux-cli-command-builder",
                "tls-ssl-cipher-config-generator",
                "hosts-file-formatter-deduplicator",
                "ssh-config-file-generator",
                "gitignore-template-generator",
                "github-actions-ci-workflow-generator",
                "log-level-stacktrace-filter",
                "raid-disk-capacity-iops-calculator",
                "server-bandwidth-transfer-calculator",
                "jvm-heap-memory-swap-calculator",
                "well-known-port-protocol-lookup"
        )) reg(m, c, Family.SYSADMIN, false);
        for (String c : List.of(
                "openapi-swagger-validator-lister",
                "postman-collection-converter",
                "curl-to-multi-language-converter",
                "webhook-hmac-signature-verifier",
                "graphql-query-formatter-minifier",
                "graphql-sdl-to-typescript-converter",
                "json-to-openapi-schema-generator",
                "rest-api-pagination-envelope-builder",
                "oauth2-pkce-auth-url-builder",
                "curl-command-builder",
                "api-rate-limit-backoff-calculator",
                "http-cache-control-header-builder",
                "json-rpc-request-response-validator",
                "grpc-proto-to-json-template",
                "api-latency-percentile-sla-calculator",
                "multipart-form-urlencoded-builder",
                "sse-event-stream-parser",
                "http-raw-request-response-parser",
                "api-versioning-deprecation-header-builder",
                "graphql-variables-extractor"
        )) reg(m, c, Family.API, false);
        for (String c : List.of(
                "eml-raw-email-header-inspector",
                "spf-dns-record-builder-checker",
                "dmarc-dns-record-builder-parser",
                "dkim-dns-record-formatter",
                "mailto-link-builder",
                "html-email-signature-generator",
                "transactional-email-inline-html-starter",
                "email-subject-preheader-spam-checker",
                "batch-email-syntax-role-validator",
                "ics-calendar-invite-generator-parser",
                "vcard-vcf-contact-generator-parser",
                "slack-discord-embed-block-builder",
                "email-campaign-deliverability-calculator",
                "newsletter-reading-time-link-auditor",
                "plain-text-to-html-email-converter",
                "eml-attachment-text-extractor",
                "email-list-domain-grouper-cleaner",
                "professional-email-template-generator"
        )) reg(m, c, Family.EMAIL, false);
        for (String c : List.of(
                "household-50-30-20-budget-planner",
                "group-expense-debt-settler",
                "multi-appliance-electricity-bill-estimator",
                "water-usage-drip-leak-cost-calculator",
                "ac-btu-room-cooling-calculator",
                "home-solar-backup-sizing-calculator",
                "moving-box-truck-volume-estimator",
                "laundry-care-symbol-stain-guide",
                "pet-age-calorie-feeding-calculator",
                "garden-soil-mulch-plant-spacing-calculator",
                "car-ev-vs-gas-cost-depreciation-calculator",
                "travel-packing-checklist-budget-pdf",
                "subscription-tracker-annual-cost-auditor",
                "roommate-chore-rotation-schedule-pdf",
                "itemized-receipt-tax-tip-splitter",
                "emergency-fund-runway-calculator",
                "tire-size-speedometer-error-calculator",
                "gift-event-budget-planner",
                "home-maintenance-seasonal-checklist-pdf",
                "shoe-ring-clothing-gift-size-finder"
        )) reg(m, c, Family.HOME, false);
        for (String c : List.of(
                "llm-token-context-window-estimator",
                "prompt-template-variable-expander",
                "finetuning-jsonl-validator-counter",
                "chat-transcript-json-markdown-converter",
                "llm-api-cost-throughput-calculator",
                "structured-output-json-schema-builder",
                "xml-tag-prompt-wrapper",
                "rag-text-chunker-preview",
                "prompt-ab-diff-comparator",
                "prompt-pii-secret-scrubber",
                "tool-function-calling-schema-validator",
                "few-shot-example-formatter",
                "embedding-vector-storage-calculator",
                "csv-to-prompt-jsonl-builder",
                "prompt-whitespace-token-compressor",
                "llm-context-price-comparison-matrix"
        )) reg(m, c, Family.PROMPT, false);
        for (String c : List.of(
                "privacy-policy-generator",
                "terms-of-service-generator",
                "cookie-policy-consent-config-generator",
                "nda-agreement-pdf-generator",
                "freelance-service-contract-pdf",
                "dmca-takedown-notice-generator",
                "sla-uptime-downtime-calculator",
                "open-source-license-file-generator",
                "gdpr-dsr-response-template-generator",
                "subprocessor-list-page-generator",
                "wcag-accessibility-statement-generator",
                "affiliate-disclosure-disclaimer-generator",
                "data-retention-schedule-builder",
                "website-imprint-legal-notice-generator"
        )) reg(m, c, Family.LEGAL, false);
// XK-REG-END

        ENGINES = Collections.unmodifiableMap(m);
    }

    private static void reg(Map<String, EngineSpec> m, String code, Family family, boolean libreOffice) {
        m.put(code, new EngineSpec(code, family, code, libreOffice));
    }

    public boolean isRegistered(String code) {
        return code != null && ENGINES.containsKey(code);
    }

    public EngineSpec requireRegistered(String code) {
        if (code == null || !ENGINES.containsKey(code)) {
            throw BusinessException.unprocessable("Unknown or unregistered engine code: " + code);
        }
        return ENGINES.get(code);
    }

    public Set<String> registeredCodes() {
        return ENGINES.keySet();
    }
}
