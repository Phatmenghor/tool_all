package com.shadowtools.shared.utils;

/** Normalizes optional text without changing how callers handle surrounding whitespace. */
public final class OptionalText {

    private OptionalText() {}

    /** Treats empty and whitespace-only values as absent. */
    public static String blankToNull(String value) {
        return value == null || value.isBlank() ? null : value;
    }

    /** The preferred text, or the fallback when it is null or blank. */
    public static String nonBlank(String preferred, String fallback) {
        return preferred != null && !preferred.isBlank() ? preferred : fallback;
    }
}
