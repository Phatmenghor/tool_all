package com.shadowtools.free.features.media;

import static org.assertj.core.api.Assertions.assertThat;

import java.io.IOException;
import org.junit.jupiter.api.Test;
import org.springframework.core.io.ClassPathResource;

/** The sample video ships inside the service, so it can never be a broken link. */
class BundledMediaTest {

    @Test
    void theSampleVideoIsABundledNonEmptyWebmFile() throws IOException {
        var video = new ClassPathResource("sunrise.webm");

        assertThat(video.exists()).isTrue();
        byte[] header = video.getInputStream().readNBytes(4);
        // A WebM/Matroska file starts with the EBML magic number
        assertThat(header).containsExactly(0x1A, 0x45, (byte) 0xDF, (byte) 0xA3);
        assertThat(video.contentLength()).isGreaterThan(1000);
    }
}
