package com.shadowtools.free.features.auth.component;

import static org.assertj.core.api.Assertions.assertThat;
import static org.junit.jupiter.api.Assertions.assertThrows;

import com.shadowtools.free.exception.ApiException;
import org.junit.jupiter.api.Test;

class PasswordVaultTest {

    private final PasswordVault vault = new PasswordVault();

    @Test
    void hashNeverContainsThePasswordAndMatchesIt() {
        String hash = vault.hash("correct-horse-1");

        assertThat(hash).doesNotContain("correct-horse-1");
        assertThat(vault.matches("correct-horse-1", hash)).isTrue();
        assertThat(vault.matches("wrong-password", hash)).isFalse();
    }

    @Test
    void shortAndTooLongPasswordsAreRefused() {
        assertThat(assertThrows(ApiException.class, () -> vault.hash("short")).getMessage()).isEqualTo("PASSWORD_LENGTH");
        assertThat(assertThrows(ApiException.class, () -> vault.hash("x".repeat(73))).getStatus()).isEqualTo(400);
        assertThat(assertThrows(ApiException.class, () -> vault.hash(null)).getStatus()).isEqualTo(400);
    }

    @Test
    void passwordsOfTheLimitsAreAccepted() {
        assertThat(vault.hash("12345678")).isNotBlank();
        assertThat(vault.hash("x".repeat(72))).isNotBlank();
    }
}
