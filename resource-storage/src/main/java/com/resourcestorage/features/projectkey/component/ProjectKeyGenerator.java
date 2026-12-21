package com.resourcestorage.features.projectkey.component;

import com.resourcestorage.shared.constant.FileNames;

import org.springframework.stereotype.Component;

import java.security.SecureRandom;
import java.text.Normalizer;
import java.util.Base64;
import java.util.Locale;

@Component
public class ProjectKeyGenerator {
    private static final int MAX_CODE_LENGTH = 32;
    private static final int KEY_BYTES = 32;
    private static final int MIN_KEY_LENGTH = 32;
    private static final int MAX_KEY_LENGTH = 256;
    private static final String KEY_PREFIX = "sm_pk_";

    private final SecureRandom random = new SecureRandom();

    /** Turns a project name into a safe folder code: lower-case ASCII letters, digits, dashes. */
    public String generateCode(String name) {
        String code =
                Normalizer.normalize(name, Normalizer.Form.NFKD)
                        .replaceAll("\\p{M}+", "")
                        .toLowerCase(Locale.ROOT)
                        .replaceAll("[^a-z0-9]+", "-")
                        .replaceAll("^-|-$", "");

        if (code.isEmpty()) {
            return "project";
        }
        if (code.charAt(0) < 'a' || code.charAt(0) > 'z') {
            code = "p-" + code;
        }
        if (code.length() > MAX_CODE_LENGTH) {
            code = code.substring(0, MAX_CODE_LENGTH).replaceFirst("-$", "");
        }
        if (FileNames.reservedProjectCode(code)) {
            code = "p-" + code;
        }
        return code;
    }

    /** A new random secret key (256 bits, URL-safe). */
    public String generate() {
        byte[] bytes = new byte[KEY_BYTES];
        random.nextBytes(bytes);
        return KEY_PREFIX + Base64.getUrlEncoder().withoutPadding().encodeToString(bytes);
    }

    /** Cheap length check before any database lookup. */
    public boolean isValidLength(String key) {
        return key != null
                && key.length() >= MIN_KEY_LENGTH
                && key.length() <= MAX_KEY_LENGTH
                && key.codePointCount(0, key.length()) <= 255;
    }
}
