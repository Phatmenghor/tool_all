package com.resourcestorage.features.projectkey.component;

import com.resourcestorage.shared.constant.FileNames;
import com.resourcestorage.shared.constant.Limits;
import com.resourcestorage.shared.constant.Patterns;

import org.springframework.stereotype.Component;

import java.security.SecureRandom;
import java.text.Normalizer;
import java.util.Base64;
import java.util.Locale;

@Component
public class ProjectKeyGenerator {
    private static final String KEY_PREFIX = "sm_pk_";

    private final SecureRandom random = new SecureRandom();

    /** Turns a project name into a safe folder code: lower-case ASCII letters, digits, dashes. */
    public String generateCode(String name) {
        String code =
                Normalizer.normalize(name, Normalizer.Form.NFKD)
                        .replaceAll(Patterns.COMBINING_MARKS, "")
                        .toLowerCase(Locale.ROOT)
                        .replaceAll(Patterns.NON_ALPHANUMERIC_RUN, "-")
                        .replaceAll(Patterns.EDGE_DASH, "");

        if (code.isEmpty()) {
            return "project";
        }
        if (code.charAt(0) < 'a' || code.charAt(0) > 'z') {
            code = "p-" + code;
        }
        if (code.length() > Limits.PROJECT_CODE_MAX) {
            code = code.substring(0, Limits.PROJECT_CODE_MAX).replaceFirst(Patterns.TRAILING_DASH, "");
        }
        if (FileNames.reservedProjectCode(code)) {
            code = "p-" + code;
        }
        return code;
    }

    /** A new random secret key (256 bits, URL-safe). */
    public String generate() {
        byte[] bytes = new byte[Limits.PROJECT_KEY_BYTES];
        random.nextBytes(bytes);
        return KEY_PREFIX + Base64.getUrlEncoder().withoutPadding().encodeToString(bytes);
    }

    /** Cheap length check before any database lookup. */
    public boolean isValidLength(String key) {
        return key != null
                && key.length() >= Limits.PROJECT_KEY_MIN
                && key.length() <= Limits.PROJECT_KEY_MAX
                && key.codePointCount(0, key.length()) <= Limits.PROJECT_KEY_COLUMN_MAX;
    }
}
