package com.shadowtools.features.jobs.service;

import com.shadowtools.exception.BusinessException;
import org.springframework.stereotype.Component;

import java.util.Collections;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;

/**
 * Security-critical compiled registry of allowed PDF processing engine codes.
 * Database values are identifiers only; unknown engine codes are rejected at save time and execution time.
 */
@Component
public class EngineRegistry {

    public enum Family {
        CONVERSION, MERGE_SPLIT, COMPRESSION, EDITING, SECURITY, EXTRACTION, COMPARISON, SIGNATURE, OCR, FORMS, PRODUCTIVITY, ADVANCED, INFO, AI
    }

    public record EngineSpec(String code, Family family, String workerSlug, boolean requiresLibreOffice) {}

    private static final Map<String, EngineSpec> ENGINES;

    static {
        Map<String, EngineSpec> m = new LinkedHashMap<>();

        // Convert PDF (19)
        for (String c : List.of(
                "pdf-to-word", "pdf-to-excel", "pdf-to-powerpoint", "pdf-to-png", "pdf-to-jpg",
                "pdf-to-webp", "pdf-to-tiff", "pdf-to-svg", "pdf-to-html", "pdf-to-txt",
                "pdf-to-csv", "pdf-to-markdown", "pdf-to-epub", "pdf-to-rtf", "pdf-to-json",
                "pdf-to-xml", "pdf-to-pdfa", "pdf-to-bmp", "pdf-to-gif"
        )) reg(m, c, Family.CONVERSION, false);

        // Convert to PDF (20)
        for (String c : List.of(
                "jpg-to-pdf", "png-to-pdf", "webp-to-pdf", "tiff-to-pdf", "bmp-to-pdf",
                "gif-to-pdf", "heic-to-pdf", "svg-to-pdf", "html-to-pdf", "text-to-pdf",
                "csv-to-pdf", "markdown-to-pdf", "epub-to-pdf"
        )) reg(m, c, Family.CONVERSION, false);
        for (String c : List.of(
                "rtf-to-pdf", "word-to-pdf", "excel-to-pdf", "powerpoint-to-pdf",
                "odt-to-pdf", "ods-to-pdf", "odp-to-pdf"
        )) reg(m, c, Family.CONVERSION, true);

        // Organize PDF (22)
        for (String c : List.of(
                "merge-pdf", "split-pdf", "rotate-pdf", "extract-pdf-pages", "delete-pdf-pages",
                "rearrange-pdf-pages", "reverse-pdf-pages", "organize-pdf-pages", "add-blank-pages",
                "duplicate-pdf-pages", "sort-pdf-pages", "crop-pdf", "resize-pdf-pages",
                "change-pdf-page-size", "add-page-numbers", "add-headers-and-footers",
                "remove-blank-pages", "interleave-pdf-pages", "split-pdf-by-file-size",
                "split-pdf-by-page-count", "split-pdf-by-bookmarks", "split-pdf-by-text"
        )) reg(m, c, Family.MERGE_SPLIT, false);

        // Edit PDF (18)
        for (String c : List.of(
                "edit-pdf", "edit-pdf-text", "add-text-to-pdf", "add-images-to-pdf",
                "add-shapes-to-pdf", "draw-on-pdf", "highlight-pdf", "underline-pdf-text",
                "strikethrough-pdf-text", "add-comments-to-pdf", "add-sticky-notes",
                "remove-watermark", "watermark-pdf", "add-pdf-background",
                "change-pdf-background-color", "add-links-to-pdf", "edit-pdf-metadata",
                "add-stamps-to-pdf"
        )) reg(m, c, Family.EDITING, false);

        // PDF Security (7 server; pdf-password-strength-checker is CLIENT_SIDE)
        for (String c : List.of(
                "unlock-pdf", "protect-pdf", "set-pdf-permissions", "redact-pdf",
                "permanently-remove-sensitive-information", "remove-hidden-information",
                "verify-pdf-integrity"
        )) reg(m, c, Family.SECURITY, false);

        // Compress & Optimize (10)
        for (String c : List.of(
                "compress-pdf", "convert-pdf-to-grayscale", "convert-pdf-to-black-and-white",
                "flatten-pdf", "linearize-pdf", "repair-pdf", "remove-duplicate-pdf-objects",
                "remove-embedded-images", "remove-embedded-fonts", "remove-pdf-metadata"
        )) reg(m, c, Family.COMPRESSION, false);

        // OCR & Scanning (19)
        for (String c : List.of(
                "ocr-pdf", "ocr-selected-pages", "ocr-selected-region", "scan-to-pdf",
                "detect-pdf-document-language", "auto-rotate-scanned-pages", "deskew-scanned-pdf",
                "remove-scan-noise", "enhance-scanned-pdf", "ocr-to-word", "ocr-to-excel",
                "ocr-to-txt", "ocr-to-csv", "ocr-to-json", "ocr-handwriting", "ocr-receipt",
                "ocr-invoice", "ocr-id-card", "ocr-passport"
        )) reg(m, c, Family.OCR, false);

        // PDF Forms (10)
        for (String c : List.of(
                "create-pdf-forms", "fill-pdf-forms", "extract-pdf-form-fields", "edit-pdf-form-fields",
                "pdf-form-builder", "auto-fill-pdf-forms", "import-pdf-form-data",
                "flatten-pdf-forms", "pdf-form-templates", "validate-pdf-form-fields"
        )) reg(m, c, Family.FORMS, false);

        // PDF Signatures (8)
        for (String c : List.of(
                "sign-pdf", "request-electronic-signature", "verify-pdf-signature",
                "add-digital-certificate", "validate-digital-certificate",
                "add-multiple-signature-fields", "signature-placement-tool",
                "verify-document-signature-integrity"
        )) reg(m, c, Family.SIGNATURE, false);

        // Extract PDF Data (13)
        for (String c : List.of(
                "extract-pdf-text", "extract-pdf-images", "extract-pdf-tables", "extract-pdf-links",
                "extract-pdf-annotations", "extract-pdf-attachments", "extract-pdf-bookmarks",
                "extract-pdf-form-data", "extract-pdf-fonts", "extract-pdf-page-dimensions",
                "extract-pdf-colors", "extract-pdf-structured-data", "extract-pdf-key-value-pairs"
        )) reg(m, c, Family.EXTRACTION, false);

        // PDF Comparison (6)
        for (String c : List.of(
                "pdf-comparison", "compare-pdf-metadata", "compare-pdf-text",
                "visual-pdf-comparison", "compare-pdf-page-images", "detect-document-changes"
        )) reg(m, c, Family.COMPARISON, false);

        // PDF Productivity (6 server; 4 viewers are CLIENT_SIDE)
        for (String c : List.of(
                "pdf-full-text-search", "search-and-highlight-pdf", "find-and-replace-pdf-text",
                "pdf-bookmark-manager", "pdf-table-of-contents-generator", "pdf-document-outline"
        )) reg(m, c, Family.PRODUCTIVITY, false);

        // Advanced PDF Tools (14)
        for (String c : List.of(
                "pdfa-converter", "pdfa-validator", "pdf-portfolio-creator", "pdf-booklet-maker",
                "n-up-pdf", "pdf-imposition-tool", "pdf-print-ready-converter",
                "add-bleed-to-pdf", "add-margins-to-pdf", "qr-code-generator-for-pdf",
                "pdf-page-dimension-analyzer", "pdf-font-analyzer", "pdf-page-count-analyzer",
                "pdf-file-size-analyzer"
        )) reg(m, c, Family.ADVANCED, false);

        // PDF Information & Validation (10)
        for (String c : List.of(
                "pdf-metadata-viewer", "pdf-metadata-editor", "pdf-version-checker",
                "pdf-compatibility-checker", "pdf-page-size-checker", "pdf-font-inspector",
                "pdf-structure-analyzer", "pdfa-compliance-checker",
                "pdf-encryption-inspector", "pdf-digital-signature-inspector"
        )) reg(m, c, Family.INFO, false);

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
