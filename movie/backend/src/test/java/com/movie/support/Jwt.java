package com.movie.support;

import com.movie.security.jwt.JWTGenerator;

import org.springframework.test.util.ReflectionTestUtils;

/** A ready {@link JWTGenerator} for tests. */
public final class Jwt {
    public static final String SECRET = "t".repeat(64);

    private Jwt() {}

    public static JWTGenerator generator() {
        return generator(SECRET, 300_000L);
    }

    public static JWTGenerator generator(String secret, long ttlMillis) {
        var generator = new JWTGenerator();
        ReflectionTestUtils.setField(generator, "jwtSecret", secret);
        ReflectionTestUtils.setField(generator, "jwtExpiration", ttlMillis);
        ReflectionTestUtils.invokeMethod(generator, "init");
        return generator;
    }
}
