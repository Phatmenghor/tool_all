package com.shadowtools.free.features.media.component;

import static com.shadowtools.free.exception.ApiException.require;

import com.shadowtools.free.exception.ApiException;
import com.shadowtools.free.shared.constant.LimitConstants;
import java.io.IOException;
import java.util.Locale;
import java.util.Set;
import javax.imageio.ImageIO;
import javax.imageio.ImageReader;
import javax.imageio.stream.ImageInputStream;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Component;
import org.springframework.web.multipart.MultipartFile;

/** Checks an uploaded picture (real PNG or JPEG, not too big) and re-encodes it as PNG. */
@Component
@RequiredArgsConstructor
public class ImageNormalizer {

    private final ImageSynthesizer synthesizer;

    /** The PNG bytes of a valid upload; refuses anything else with 413 or 415. */
    public byte[] toPng(MultipartFile file) {
        // Refuse files over the upload limit before reading them
        require(file.getSize() <= LimitConstants.MAX_UPLOAD_BYTES, 413, "FILE_TOO_LARGE");

        try (ImageInputStream input = ImageIO.createImageInputStream(file.getInputStream())) {
            var readers = ImageIO.getImageReaders(input);
            require(readers.hasNext(), 415, "IMAGE_REQUIRED");
            ImageReader reader = readers.next();
            try {
                // Only PNG and JPEG content is accepted, whatever the file name says
                require(Set.of("png", "jpeg").contains(reader.getFormatName().toLowerCase(Locale.ROOT)), 415, "UNSUPPORTED_IMAGE");
                reader.setInput(input);

                // Refuse huge pixel counts that would exhaust memory
                require((long) reader.getWidth(0) * reader.getHeight(0) <= 4_000_000, 413, "IMAGE_TOO_LARGE");

                return synthesizer.png(reader.read(0));
            } finally {
                reader.dispose();
            }
        } catch (IOException e) {
            throw new ApiException(415, "INVALID_IMAGE");
        }
    }
}
