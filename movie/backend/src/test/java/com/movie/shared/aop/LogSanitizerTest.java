package com.movie.shared.aop;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;

import com.movie.config.LoggingProperties;
import org.junit.jupiter.api.Test;

class LogSanitizerTest {
    private static LogSanitizer sanitizer(int max) {
        LoggingProperties props = new LoggingProperties();
        props.setMaxBodyLength(max);
        props.setMask("***");
        return new LogSanitizer(props);
    }

    @Test
    void masksSecretPairsInJsonAndFormText() {
        String out =
                sanitizer(500)
                        .clean(
                                "{\"password\":\"hunter2\",\"user\":\"ann\",\"refreshToken\":\"r1x\"}"
                                        + " otp=123456&cookie=sidvalue");
        for (String leaked : new String[] {"hunter2", "r1x", "123456", "sidvalue"}) {
            assertFalse(out.contains(leaked), leaked + " leaked in " + out);
        }
        assertTrue(out.contains("\"user\":\"ann\""));
    }

    @Test
    void masksBearerTokens() {
        assertFalse(sanitizer(500).clean("header Bearer abc.def-ghi").contains("abc.def-ghi"));
    }

    @Test
    void cutsLongTextAndFlattensControlCharacters() {
        String cut = sanitizer(60).clean("x".repeat(200));
        assertTrue(cut.endsWith("...(truncated)"));
        assertTrue(cut.length() < 100);
        assertEquals("/api/a_b", LogSanitizer.pathOnly("/api/a\nb?token=secret"));
    }
}
