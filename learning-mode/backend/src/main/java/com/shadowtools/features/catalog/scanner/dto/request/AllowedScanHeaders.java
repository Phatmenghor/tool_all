package com.shadowtools.features.catalog.scanner.dto.request;

import jakarta.validation.Constraint;
import jakarta.validation.ConstraintValidator;
import jakarta.validation.ConstraintValidatorContext;
import jakarta.validation.Payload;

import java.lang.annotation.Documented;
import java.lang.annotation.ElementType;
import java.lang.annotation.Retention;
import java.lang.annotation.RetentionPolicy;
import java.lang.annotation.Target;
import java.util.Locale;
import java.util.Map;
import java.util.Set;

/** Request headers the scanner may send: a fixed allow-list, short printable values. */
@Documented
@Constraint(validatedBy = AllowedScanHeaders.Validator.class)
@Target({ElementType.FIELD})
@Retention(RetentionPolicy.RUNTIME)
public @interface AllowedScanHeaders {

    String message() default "Only User-Agent, Accept, Accept-Language, Accept-Encoding, Cache-Control and Pragma are allowed (short printable values)";

    Class<?>[] groups() default {};

    Class<? extends Payload>[] payload() default {};

    Set<String> ALLOWED =
            Set.of("user-agent", "accept", "accept-language", "accept-encoding", "cache-control", "pragma");

    class Validator implements ConstraintValidator<AllowedScanHeaders, Map<String, String>> {
        @Override
        public boolean isValid(Map<String, String> headers, ConstraintValidatorContext context) {
            if (headers == null || headers.isEmpty()) return true;
            if (headers.size() > 6) return false;
            Set<String> seen = new java.util.HashSet<>();
            for (Map.Entry<String, String> e : headers.entrySet()) {
                String name = e.getKey() == null ? "" : e.getKey().toLowerCase(Locale.ROOT);
                if (!ALLOWED.contains(name) || !seen.add(name)) return false;
                String value = e.getValue();
                if (value == null || value.length() > 256) return false;
                for (int i = 0; i < value.length(); i++) {
                    char c = value.charAt(i);
                    if (c < 0x20 || c > 0x7e) return false;
                }
            }
            return true;
        }
    }
}
