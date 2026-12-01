package com.shadowtools.features.jobs.service;

import com.shadowtools.exception.BusinessException;
import org.springframework.stereotype.Component;

import java.util.Collections;
import java.util.LinkedHashMap;
import java.util.Map;
import java.util.Set;

/**
 * Security-critical compiled registry of allowed PDF processing engine codes.
 * Database values are identifiers only; unknown engine codes are rejected at save time and execution time.
 */
@Component
public class EngineRegistry {

    public enum Family {
        CONVERSION, MERGE_SPLIT, COMPRESSION, EDITING, SECURITY, EXTRACTION, COMPARISON, SIGNATURE
    }

    public record EngineSpec(String code, Family family, String workerSlug, boolean requiresLibreOffice) {}

    private static final Map<String, EngineSpec> ENGINES;

    static {
        Map<String, EngineSpec> m = new LinkedHashMap<>();
        // 22 core active engines
        reg(m, "pdf-to-word", Family.CONVERSION, false);
        reg(m, "pdf-to-excel", Family.CONVERSION, false);
        reg(m, "pdf-to-powerpoint", Family.CONVERSION, false);
        reg(m, "pdf-to-jpg", Family.CONVERSION, false);
        reg(m, "jpg-to-pdf", Family.CONVERSION, false);
        reg(m, "html-to-pdf", Family.CONVERSION, false);
        reg(m, "text-to-pdf", Family.CONVERSION, false);
        reg(m, "merge-pdf", Family.MERGE_SPLIT, false);
        reg(m, "split-pdf", Family.MERGE_SPLIT, false);
        reg(m, "rotate-pdf", Family.MERGE_SPLIT, false);
        reg(m, "extract-pdf-pages", Family.MERGE_SPLIT, false);
        reg(m, "delete-pdf-pages", Family.MERGE_SPLIT, false);
        reg(m, "rearrange-pdf-pages", Family.MERGE_SPLIT, false);
        reg(m, "compress-pdf", Family.COMPRESSION, false);
        reg(m, "unlock-pdf", Family.SECURITY, false);
        reg(m, "protect-pdf", Family.SECURITY, false);
        reg(m, "edit-pdf", Family.EDITING, false);
        reg(m, "watermark-pdf", Family.EDITING, false);
        reg(m, "add-page-numbers", Family.EDITING, false);
        reg(m, "sign-pdf", Family.SIGNATURE, false);
        reg(m, "pdf-metadata-viewer", Family.EXTRACTION, false);
        reg(m, "pdf-comparison", Family.COMPARISON, false);

        // 3 LibreOffice engines (ENGINE_UNAVAILABLE when soffice missing)
        reg(m, "word-to-pdf", Family.CONVERSION, true);
        reg(m, "excel-to-pdf", Family.CONVERSION, true);
        reg(m, "powerpoint-to-pdf", Family.CONVERSION, true);

        // Phase-2 high-value engines
        reg(m, "pdf-to-png", Family.CONVERSION, false);
        reg(m, "png-to-pdf", Family.CONVERSION, false);
        reg(m, "extract-pdf-text", Family.EXTRACTION, false);
        reg(m, "remove-pdf-metadata", Family.SECURITY, false);
        reg(m, "reverse-pdf-pages", Family.MERGE_SPLIT, false);
        reg(m, "convert-pdf-to-grayscale", Family.COMPRESSION, false);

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
