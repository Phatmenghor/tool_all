package com.shadowtools.shared.utils;

/** Normalizes optional text without changing how callers handle surrounding whitespace. */
public final class OptionalText {

    private OptionalText() {}

    /** Treats empty and whitespace-only values as absent. */
    public static String blankToNull(String value) {
        return value == null || value.isBlank() ? null : value;
    }

    /** Treats blank values as absent and applies Java's legacy trim to populated values. */
    public static String trimmedOrNull(String value) {
        return value == null || value.isBlank() ? null : value.trim();
    }

    /** Treats blank values as absent and strips Unicode whitespace from populated values. */
    public static String strippedOrNull(String value) {
        return value == null || value.isBlank() ? null : value.strip();
    }
}
