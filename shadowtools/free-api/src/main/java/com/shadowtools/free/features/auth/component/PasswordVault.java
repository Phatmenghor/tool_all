package com.shadowtools.free.features.auth.component;

import static com.shadowtools.free.exception.ApiException.require;

import java.nio.charset.StandardCharsets;
import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;
import org.springframework.stereotype.Component;

/** Checks password rules and turns passwords into BCrypt hashes. */
@Component
public class PasswordVault {

    /** BCrypt only reads the first 72 bytes. */
    private static final int MAX_BYTES = 72;

    private final BCryptPasswordEncoder encoder = new BCryptPasswordEncoder();

    /** Returns the hash of a password that is 8 characters or more and at most 72 bytes. */
    public String hash(String password) {
        require(password != null && password.length() >= 8 && password.getBytes(StandardCharsets.UTF_8).length <= MAX_BYTES, 400, "PASSWORD_LENGTH");

        return encoder.encode(password);
    }

    public boolean matches(String password, String hash) {
        return encoder.matches(password, hash);
    }
}
