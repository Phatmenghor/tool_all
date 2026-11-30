package com.shadowtools.shared.utils;

import java.text.Normalizer;
import java.util.Locale;
import java.util.function.Predicate;

public final class SlugUtils {
    private SlugUtils() {}

    public static String slugify(String input) {
        if (input == null) return "";
        String s = Normalizer.normalize(input, Normalizer.Form.NFD)
                .replaceAll("\\p{M}", "")
                .toLowerCase(Locale.ROOT)
                .replaceAll("[^a-z0-9]+", "-")
                .replaceAll("(^-+|-+$)", "");
        return s.isEmpty() ? "item" : s;
    }

    /** Returns a slug unique according to {@code exists}, appending -2, -3 ... as needed. */
    public static String uniqueSlug(String base, Predicate<String> exists) {
        String slug = slugify(base);
        String candidate = slug;
        int i = 2;
        while (exists.test(candidate)) {
            candidate = slug + "-" + i++;
        }
        return candidate;
    }
}
