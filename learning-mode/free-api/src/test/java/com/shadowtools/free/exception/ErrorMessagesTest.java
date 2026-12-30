package com.shadowtools.free.exception;

import static org.assertj.core.api.Assertions.assertThat;

import org.junit.jupiter.api.Test;

class ErrorMessagesTest {

    @Test
    void knownCodesHaveAPersonSentence() {
        assertThat(ErrorMessages.of("API_KEY_REQUIRED")).isEqualTo("API key is required for this operation");
        assertThat(ErrorMessages.of("API_KEY_EXPIRED")).isEqualTo("Your API key has expired");
    }

    @Test
    void otherCodesAreSpelledOut() {
        assertThat(ErrorMessages.of("SOME_NEW_CODE")).isEqualTo("some new code");
    }
}
