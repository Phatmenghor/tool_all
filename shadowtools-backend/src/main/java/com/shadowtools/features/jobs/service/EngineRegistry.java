package com.shadowtools.features.jobs.service;

import com.shadowtools.exception.BusinessException;
import org.springframework.stereotype.Component;

import java.util.Collections;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;

/**
 * Security-critical compiled registry of allowed processing engine codes for the curated platform catalog.
 * Database values are identifiers only; unknown engine codes are rejected at save time and execution time.
 */
@Component
public class EngineRegistry {

    public enum Family {
        CONVERSION, MERGE_SPLIT, COMPRESSION, EDITING, SECURITY, SIGNATURE,
        IMAGE, DEV, AUDIO, VIDEO, TEXT, OFFICE, FILE, DATA, QR, CALC, UNIT, TIME, COLOR, PRIVACY, JSON
    }

    public record EngineSpec(String code, Family family, String workerSlug, boolean requiresLibreOffice) {}

    private static final Map<String, EngineSpec> ENGINES;

    static {
        Map<String, EngineSpec> m = new LinkedHashMap<>();

        // PDF Tools (22)
        for (String c : List.of(
                "pdf-to-word", "pdf-to-excel", "pdf-to-powerpoint", "pdf-to-jpg", "pdf-to-png",
                "jpg-to-pdf", "png-to-pdf"
        )) reg(m, c, Family.CONVERSION, false);
        for (String c : List.of(
                "word-to-pdf", "excel-to-pdf", "powerpoint-to-pdf"
        )) reg(m, c, Family.CONVERSION, true);
        for (String c : List.of(
                "merge-pdf", "split-pdf", "delete-pdf-pages", "extract-pdf-pages",
                "rearrange-pdf-pages", "rotate-pdf", "add-page-numbers"
        )) reg(m, c, Family.MERGE_SPLIT, false);
        reg(m, "watermark-pdf", Family.EDITING, false);
        for (String c : List.of("protect-pdf", "unlock-pdf")) reg(m, c, Family.SECURITY, false);
        reg(m, "compress-pdf", Family.COMPRESSION, false);
        reg(m, "sign-pdf", Family.SIGNATURE, false);

        // Image Tools (16)
        for (String c : List.of(
                "jpg-to-png", "png-to-jpg", "webp-to-png", "png-to-webp", "webp-to-jpg", "jpg-to-webp",
                "heic-to-jpg", "svg-to-png", "ico-converter", "compress-image", "resize-image",
                "crop-image", "image-editor", "watermark-image", "image-collage-maker", "strip-image-metadata"
        )) reg(m, c, Family.IMAGE, false);

        // Developer Tools (22)
        for (String c : List.of(
                "json-formatter", "json-minifier", "json-to-yaml", "yaml-to-json", "json-to-csv", "csv-to-json",
                "sql-formatter", "base64-encoder", "base64-decoder", "url-encoder", "url-decoder", "jwt-decoder", "jwt-generator",
                "hash-generator", "uuid-generator", "password-generator", "regex-tester", "text-diff-checker",
                "case-converter", "word-char-byte-counter", "lorem-ipsum-generator",
                "unix-timestamp-converter", "cron-expression-parser"
        )) reg(m, c, Family.DEV, false);

        // Video Tools (10)
        for (String c : List.of(
                "video-format-converter", "video-compressor-target-size", "video-trimmer-cutter",
                "video-merger-concatenator", "video-resizer-aspect-ratio-cropper", "video-to-audio-extractor",
                "video-mute-remove-audio", "video-to-gif-converter", "video-speed-changer", "video-rotate-flip-editor"
        )) reg(m, c, Family.VIDEO, false);

        // Audio Tools (8)
        for (String c : List.of(
                "audio-format-converter", "audio-trimmer-cutter", "audio-merger-joiner",
                "audio-compressor-size-reducer", "audio-volume-normalizer-booster", "audio-speed-pitch-changer",
                "audio-ringtone-maker", "audio-noise-reduction-highpass-filter"
        )) reg(m, c, Family.AUDIO, false);

        // Text Tools (8)
        for (String c : List.of(
                "remove-extra-spaces", "remove-line-breaks", "remove-empty-lines", "find-and-replace-text",
                "compare-lists", "extract-emails", "extract-urls", "word-frequency-counter"
        )) reg(m, c, Family.TEXT, false);

        // Document & Office Tools (8)
        for (String c : List.of(
                "word-to-txt", "word-to-html", "word-to-markdown", "merge-word-documents",
                "merge-excel-workbooks", "split-excel-sheets", "remove-office-metadata"
        )) reg(m, c, Family.OFFICE, false);
        reg(m, "powerpoint-to-images", Family.OFFICE, true);

        // File & Archive Tools (7)
        for (String c : List.of(
                "create-zip-archive", "extract-zip-archive", "zip-inspector", "csv-to-excel",
                "excel-to-csv", "file-hash-generator", "file-checksum-verifier"
        )) reg(m, c, Family.FILE, false);

        // Data & CSV Tools (6)
        for (String c : List.of(
                "clean-csv-data", "deduplicate-csv-rows", "filter-csv-rows",
                "sort-csv-rows", "split-csv-file", "csv-to-sql-inserts"
        )) reg(m, c, Family.DATA, false);

        // QR & Barcode Tools (6)
        for (String c : List.of(
                "styled-qr-code-generator", "wifi-qr-generator", "vcard-qr-generator",
                "qr-code-scanner", "barcode-generator", "barcode-scanner"
        )) reg(m, c, Family.QR, false);

        // Calculator Tools (10)
        for (String c : List.of(
                "scientific-calculator", "percentage-calculator", "loan-emi-calculator", "mortgage-calculator",
                "compound-interest-calculator", "discount-calculator", "sales-tax-vat-calculator",
                "tip-bill-split-calculator", "age-calculator", "bmi-calculator"
        )) reg(m, c, Family.CALC, false);

        // Unit Conversion Tools (8)
        for (String c : List.of(
                "length-distance-converter", "weight-mass-converter", "temperature-converter",
                "area-converter", "volume-capacity-converter", "speed-velocity-converter",
                "data-storage-converter", "css-typography-unit-converter"
        )) reg(m, c, Family.UNIT, false);

        // Date & Time Tools (5)
        for (String c : List.of(
                "timezone-converter", "world-clock-meeting-planner", "add-subtract-time-calculator",
                "working-days-calculator", "countdown-target-calculator"
        )) reg(m, c, Family.TIME, false);

        // Color Tools (5)
        for (String c : List.of(
                "color-picker-inspector", "color-harmony-generator", "tints-and-shades-generator",
                "css-gradient-generator", "color-contrast-matrix-checker"
        )) reg(m, c, Family.COLOR, false);

        // Security & Privacy Tools (5)
        for (String c : List.of(
                "aes-gcm-text-encryptor", "encrypted-file-vault", "ssh-keypair-generator",
                "totp-2fa-authenticator-helper", "password-entropy-crack-time-calculator"
        )) reg(m, c, Family.PRIVACY, false);

        // JSON Tools (144, all in the browser)
        for (String c : List.of(
                "json-to-typescript", "json-to-javascript", "json-to-java", "json-to-python", "json-to-go", "json-to-kotlin",
                "json-to-dart", "json-to-csharp", "json-to-cpp", "json-to-php", "json-to-swift", "json-to-rust",
                "json-to-ruby", "json-to-scala", "json-to-objective-c", "json-to-groovy", "json-to-lua", "json-to-perl",
                "json-to-r", "json-to-elixir", "json-to-haskell", "json-to-visual-basic", "json-to-xml", "xml-to-json",
                "json-to-excel", "excel-to-json", "json-to-html-table", "html-table-to-json", "json-to-markdown",
                "markdown-table-to-json", "json-to-toml", "toml-to-json", "json-to-bson", "bson-to-json", "json-to-jsonl",
                "jsonl-to-json", "json-to-base64", "base64-to-json", "json-to-url-parameters", "url-parameters-to-json",
                "json-to-properties", "properties-to-json", "json-to-env", "env-to-json", "json-to-sql",
                "sql-results-to-json", "json-to-pdf", "json-to-text", "text-to-json", "json-to-tsv", "tsv-to-json",
                "json-to-json5", "json5-to-json", "json-to-messagepack", "messagepack-to-json", "json-beautifier",
                "json-editor", "json-validator", "json-viewer", "json-tree-viewer", "json-table-viewer", "json-graph-viewer",
                "json-compare", "json-diff", "json-repair", "json-escape", "json-unescape", "json-stringify", "json-parse",
                "json-sort-keys", "json-sort-array", "json-remove-duplicates", "json-remove-null-values",
                "json-remove-empty-fields", "json-merge", "json-split", "json-flatten", "json-unflatten",
                "json-search-replace", "json-key-renamer", "json-case-converter", "json-size-calculator",
                "json-mask-sensitive-data", "json-random-data-generator", "json-filter", "json-key-extractor",
                "json-value-extractor", "json-array-to-object", "json-object-to-array", "json-structure-analyzer",
                "json-statistics", "json-key-counter", "json-array-counter", "json-depth-calculator", "json-to-json-schema",
                "json-schema-generator", "json-schema-to-json", "json-schema-validator", "json-schema-faker",
                "json-schema-editor", "json-schema-viewer", "json-schema-compare", "json-to-zod", "json-to-yup",
                "json-to-joi", "json-to-openapi", "json-to-graphql", "json-to-protobuf", "json-to-avro-schema",
                "json-to-mongoose-schema", "json-to-prisma-schema", "json-to-spring-boot-dto", "json-to-jpa-entity",
                "json-to-java-lombok", "json-to-java-record", "json-to-react-props", "json-to-angular-interface",
                "json-to-python-pydantic", "json-to-python-dataclass", "json-to-sql-create-table", "json-to-sql-insert",
                "json-to-sql-update", "json-to-mongodb-document", "json-to-mock-api-response", "json-to-curl",
                "json-to-form-data", "json-to-html-form", "json-schema-to-typescript", "jsonpath-tester", "jmespath-tester",
                "json-pointer-tester", "json-patch-generator", "json-patch-apply", "json-merge-patch", "json-query-editor",
                "json-expression-evaluator", "json-data-generator", "json-redactor", "json-anonymizer", "json-canonicalizer",
                "json-array-pagination", "json-array-group-by", "json-array-filter", "json-array-aggregator"
        )) reg(m, c, Family.JSON, false);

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
