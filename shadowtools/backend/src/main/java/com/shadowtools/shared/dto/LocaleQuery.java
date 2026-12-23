package com.shadowtools.shared.dto;

import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;
import lombok.Data;

import java.util.Locale;

/**
 * {@code ?lang=} on public category reads. Bound with {@code @ModelAttribute}: GET requests carry no
 * body.
 */
@Data
public class LocaleQuery {
    @Size(max = 10)
    @Pattern(
            regexp = "^$|^[A-Za-z]{2,3}([-_][A-Za-z0-9]{2,4})?$",
            message = "lang must be a language code such as en or km")
    private String lang;

    /**
     * Supported content locale: "kh" for Khmer (lang or Accept-Language starting with kh / km),
     * otherwise "en".
     */
    public String locale(String acceptLanguage) {
        return resolve(lang, acceptLanguage);
    }

    /** Same rule for callers that only have the Accept-Language header. */
    public static String resolve(String lang, String acceptLanguage) {
        String candidate = (lang != null && !lang.isBlank()) ? lang : acceptLanguage;
        if (candidate != null) {
            String low = candidate.trim().toLowerCase(Locale.ROOT);
            if (low.startsWith("kh") || low.startsWith("km")) return "kh";
        }
        return "en";
    }
}
