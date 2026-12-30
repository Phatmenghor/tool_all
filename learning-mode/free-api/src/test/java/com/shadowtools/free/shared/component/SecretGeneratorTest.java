package com.shadowtools.free.shared.component;

import static org.assertj.core.api.Assertions.assertThat;

import org.junit.jupiter.api.Test;

class SecretGeneratorTest {

    private final SecretGenerator generator = new SecretGenerator();

    @Test
    void urlSafeSecretHasTheExpectedLengthAndAlphabet() {
        String secret = generator.randomUrlSafeSecret(32);

        // 32 bytes encode to 43 characters without padding
        assertThat(secret).hasSize(43).matches("[A-Za-z0-9_-]+");
    }

    @Test
    void secretsDoNotRepeat() {
        assertThat(generator.randomUrlSafeSecret(32)).isNotEqualTo(generator.randomUrlSafeSecret(32));
    }
}
