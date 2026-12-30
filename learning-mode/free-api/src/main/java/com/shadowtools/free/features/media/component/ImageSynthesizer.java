package com.shadowtools.free.features.media.component;

import com.shadowtools.free.features.media.models.RandomMediaKind;
import java.awt.Color;
import java.awt.Graphics2D;
import java.awt.image.BufferedImage;
import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.util.Random;
import javax.imageio.ImageIO;
import org.springframework.stereotype.Component;

/** Draws the sample pictures (avatar, product, poster, cover, banner) as PNG bytes. */
@Component
public class ImageSynthesizer {

    /** The same {@code random} seed always draws the same picture. */
    public byte[] draw(RandomMediaKind kind, int width, int height, Random random) throws IOException {
        BufferedImage image = new BufferedImage(width, height, BufferedImage.TYPE_INT_RGB);
        Graphics2D g = image.createGraphics();

        // A calm coloured background, then a simple figure that suits the kind
        g.setColor(Color.getHSBColor(random.nextFloat(), .6f, .65f));
        g.fillRect(0, 0, width, height);
        g.setColor(new Color(255, 224, 173));
        if (kind == RandomMediaKind.AVATAR) {
            g.fillOval(width / 3, height / 6, width / 3, height / 3);
            g.fillOval(width / 6, height * 3 / 5, width * 2 / 3, height * 2 / 3);
        } else if (kind == RandomMediaKind.PRODUCT_IMAGE) {
            g.fillRoundRect(width / 3, height / 6, width / 3, 2 * height / 3, 20, 20);
            g.setColor(Color.DARK_GRAY);
            g.fillRect(width / 3 + 8, height / 6 + 8, width / 3 - 16, 2 * height / 3 - 25);
        } else {
            g.fillOval(width / 3, height / 5, width / 4, width / 4);
            g.setColor(new Color(20, 46, 62));
            g.fillPolygon(
                    new int[] {0, width / 3, width * 2 / 3, width, width, 0},
                    new int[] {height / 2, height / 3, height * 2 / 3, height / 2, height, height},
                    6);
        }
        g.dispose();

        return png(image);
    }

    /** Encodes any image as PNG. */
    public byte[] png(BufferedImage image) throws IOException {
        ByteArrayOutputStream out = new ByteArrayOutputStream();
        ImageIO.write(image, "png", out);

        return out.toByteArray();
    }
}
