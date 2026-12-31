package com.shadowtools.free.features.media.component;

import static org.assertj.core.api.Assertions.assertThat;
import static org.junit.jupiter.api.Assertions.assertThrows;

import com.shadowtools.free.exception.ApiException;
import com.shadowtools.free.features.media.models.RandomMediaKind;
import java.io.ByteArrayInputStream;
import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.util.Random;
import javax.imageio.ImageIO;
import org.junit.jupiter.api.Test;
import org.springframework.mock.web.MockMultipartFile;

class ImageNormalizerTest {

    private final ImageSynthesizer synthesizer = new ImageSynthesizer();
    private final ImageNormalizer normalizer = new ImageNormalizer(synthesizer);

    private byte[] png() throws IOException {
        return synthesizer.draw(RandomMediaKind.IMAGE, 40, 40, new Random(1));
    }

    private byte[] jpeg() throws IOException {
        var out = new ByteArrayOutputStream();
        ImageIO.write(ImageIO.read(new ByteArrayInputStream(png())), "jpg", out);

        return out.toByteArray();
    }

    @Test
    void pngAndJpegAreAcceptedAndReturnedAsPng() throws IOException {
        assertThat(normalizer.toPng(new MockMultipartFile("file", "a.png", "image/png", png()))).startsWith((byte) 0x89, (byte) 'P');
        assertThat(normalizer.toPng(new MockMultipartFile("file", "a.jpg", "image/jpeg", jpeg()))).startsWith((byte) 0x89, (byte) 'P');
    }

    @Test
    void aFileThatIsNotAnImageIsRefusedWhateverItsName() {
        var fake = new MockMultipartFile("file", "a.png", "image/png", "not an image".getBytes());

        assertThat(assertThrows(ApiException.class, () -> normalizer.toPng(fake)).getStatus()).isEqualTo(415);
    }

    @Test
    void aFileOverFiveMegabytesIsRefused() {
        var big = new MockMultipartFile("file", "a.png", "image/png", new byte[5 * 1024 * 1024 + 1]);

        assertThat(assertThrows(ApiException.class, () -> normalizer.toPng(big)).getStatus()).isEqualTo(413);
    }
}
