package com.shadowtools.free.shared.component;

import static org.assertj.core.api.Assertions.assertThat;

import org.junit.jupiter.api.Test;

class DigestHasherTest {

    @Test
    void hashIsTheKnownSha256Hex() {
        // SHA-256("abc")
        assertThat(DigestHasher.hash("abc")).isEqualTo("ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad");
    }

    @Test
    void hashIsStableAndSixtyFourCharacters() {
        assertThat(DigestHasher.hash("key")).isEqualTo(DigestHasher.hash("key")).hasSize(64);
        assertThat(DigestHasher.hash("key")).isNotEqualTo(DigestHasher.hash("Key"));
    }
}
