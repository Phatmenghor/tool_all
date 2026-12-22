package com.shadowtools.free.features.media.component;

import static org.assertj.core.api.Assertions.assertThat;

import com.shadowtools.free.features.media.models.RandomMediaKind;
import java.awt.image.BufferedImage;
import java.io.ByteArrayInputStream;
import java.io.IOException;
import java.util.Random;
import javax.imageio.ImageIO;
import org.junit.jupiter.api.Test;

class ImageSynthesizerTest {

    private final ImageSynthesizer synthesizer = new ImageSynthesizer();

    @Test
    void drawsAPngOfTheRequestedSize() throws IOException {
        byte[] bytes = synthesizer.draw(RandomMediaKind.AVATAR, 64, 96, new Random(1));

        BufferedImage image = ImageIO.read(new ByteArrayInputStream(bytes));
        assertThat(image.getWidth()).isEqualTo(64);
        assertThat(image.getHeight()).isEqualTo(96);
    }

    @Test
    void theSameSeedDrawsTheSamePicture() throws IOException {
        byte[] first = synthesizer.draw(RandomMediaKind.PRODUCT_IMAGE, 80, 80, new Random(7));
        byte[] second = synthesizer.draw(RandomMediaKind.PRODUCT_IMAGE, 80, 80, new Random(7));
        byte[] other = synthesizer.draw(RandomMediaKind.PRODUCT_IMAGE, 80, 80, new Random(8));

        assertThat(first).isEqualTo(second).isNotEqualTo(other);
    }

    @Test
    void everyKindCanBeDrawn() throws IOException {
        for (RandomMediaKind kind : RandomMediaKind.values()) {
            assertThat(synthesizer.draw(kind, kind.defaultWidth(), kind.defaultHeight(), new Random(3))).isNotEmpty();
        }
    }
}
