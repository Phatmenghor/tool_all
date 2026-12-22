package com.shadowtools.shared.component;

import java.security.SecureRandom;
import java.util.Base64;
import org.springframework.stereotype.Component;

/** Shared cryptographic random generator for secrets, tokens, salts and OTP codes. */
@Component
public class SecretGenerator {

    private final SecureRandom random = new SecureRandom();

    /** Generates a URL-safe Base64 secret without padding from {@code numBytes} random bytes. */
    public String randomUrlSafeSecret(int numBytes) {
        return Base64.getUrlEncoder().withoutPadding().encodeToString(randomBytes(numBytes));
    }

    /** Generates {@code numBytes} cryptographically random bytes. */
    public byte[] randomBytes(int numBytes) {
        byte[] bytes = new byte[numBytes];
        random.nextBytes(bytes);
        return bytes;
    }

    /** Generates a zero-padded numeric verification code of the requested length. */
    public String randomNumericCode(int digits) {
        int bound = (int) Math.pow(10, digits);
        return String.format("%0" + digits + "d", random.nextInt(bound));
    }
}
