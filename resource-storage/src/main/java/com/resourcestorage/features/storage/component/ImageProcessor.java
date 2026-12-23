package com.resourcestorage.features.storage.component;

import com.drew.imaging.ImageMetadataReader;
import com.drew.imaging.ImageProcessingException;
import com.drew.metadata.exif.ExifDirectoryBase;
import com.drew.metadata.exif.ExifIFD0Directory;
import com.resourcestorage.config.FileProperties;
import com.resourcestorage.exception.ApiException;
import com.resourcestorage.features.storage.dto.response.EncodedImageResponse;
import com.resourcestorage.features.storage.dto.response.EncodedImageVariantsResponse;
import com.resourcestorage.shared.enums.VariantMode;

import lombok.RequiredArgsConstructor;

import org.springframework.stereotype.Component;
import org.springframework.web.multipart.MultipartFile;

import java.awt.Color;
import java.awt.Graphics2D;
import java.awt.RenderingHints;
import java.awt.geom.AffineTransform;
import java.awt.image.BufferedImage;
import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.util.Locale;
import java.util.Set;
import java.util.concurrent.Semaphore;

import javax.imageio.IIOImage;
import javax.imageio.ImageIO;
import javax.imageio.ImageReader;
import javax.imageio.ImageWriteParam;
import javax.imageio.stream.ImageInputStream;
import javax.imageio.stream.MemoryCacheImageOutputStream;

/**
 * Validates an uploaded image, decodes it with a bounded memory footprint and re-encodes it as JPEG
 * in the sizes the API serves. At most {@value #MAX_CONCURRENT_ENCODES} images are processed at the
 * same time; extra requests are rejected with 429 instead of queueing.
 */
@Component
@RequiredArgsConstructor
public class ImageProcessor {
    private static final int MAX_CONCURRENT_ENCODES = 2;
    private static final int SMALL_EDGE = 320;
    private static final int LARGE_EDGE = 1600;
    private static final float SMALL_QUALITY = .72f;
    private static final float LARGE_QUALITY = .83f;
    private static final long BYTES_PER_MB = 1024L * 1024L;
    private static final Set<String> FORMATS = Set.of("jpeg", "jpg", "png", "webp");

    private final Semaphore slots = new Semaphore(MAX_CONCURRENT_ENCODES);
    private final FileProperties config;

    /** Encodes one size: small, or the main (medium) size. */
    public EncodedImageResponse encode(MultipartFile file, VariantMode mode) {
        return encode(file, mode, false).getPrimary();
    }

    /** Encodes the main size, the small size and keeps the original bytes. */
    public EncodedImageVariantsResponse encodeBatch(MultipartFile file) {
        return encode(file, VariantMode.BOTH, true);
    }

    private EncodedImageVariantsResponse encode(
            MultipartFile file, VariantMode mode, boolean batch) {
        validateUpload(file);
        if (!slots.tryAcquire()) {
            throw ApiException.tooManyRequests("Try uploading again shortly");
        }
        try (var raw = file.getInputStream();
                var stream = ImageIO.createImageInputStream(raw)) {
            return decodeAndEncode(file, stream, mode, batch);
        } catch (IOException | IllegalArgumentException error) {
            throw ApiException.unprocessable("Image could not be decoded", error);
        } finally {
            slots.release();
        }
    }

    private void validateUpload(MultipartFile file) {
        if (file.isEmpty()) {
            throw ApiException.badRequest("Image is empty");
        }
        if (file.getSize() > config.getMaxUploadMb() * BYTES_PER_MB) {
            throw ApiException.payloadTooLarge("Image exceeds the upload limit");
        }
    }

    private EncodedImageVariantsResponse decodeAndEncode(
            MultipartFile file, ImageInputStream stream, VariantMode mode, boolean batch)
            throws IOException {
        var readers = ImageIO.getImageReaders(stream);
        if (!readers.hasNext()) {
            throw unsupported();
        }
        var reader = readers.next();
        try {
            String format = reader.getFormatName().toLowerCase(Locale.ROOT);
            if (!FORMATS.contains(format)) {
                throw unsupported();
            }
            reader.setInput(stream, true, true);
            int target = mode == VariantMode.SMALL ? SMALL_EDGE : LARGE_EDGE;
            BufferedImage image = readSubsampled(reader, target);
            try {
                return encodeSizes(file, image, format, mode, target, batch);
            } finally {
                image.flush();
            }
        } finally {
            reader.dispose();
        }
    }

    /** Reads the image, skipping pixels when it is far larger than the size we need. */
    private BufferedImage readSubsampled(ImageReader reader, int target) throws IOException {
        int width = reader.getWidth(0);
        int height = reader.getHeight(0);
        if (width < 1 || height < 1 || (long) width * height > config.getMaxPixels()) {
            throw ApiException.payloadTooLarge("Image dimensions exceed the upload limit");
        }
        var parameters = reader.getDefaultReadParam();
        int sample = Math.max(1, Math.max(width, height) / target);
        parameters.setSourceSubsampling(sample, sample, 0, 0);
        return reader.read(0, parameters);
    }

    private EncodedImageVariantsResponse encodeSizes(
            MultipartFile file,
            BufferedImage image,
            String format,
            VariantMode mode,
            int target,
            boolean batch)
            throws IOException {
        int orientation = orientation(file);
        float quality = mode == VariantMode.SMALL ? SMALL_QUALITY : LARGE_QUALITY;
        var primary = jpeg(image, orientation, target, quality);
        if (!batch) {
            return new EncodedImageVariantsResponse(primary, null, null);
        }
        var small = jpeg(image, orientation, SMALL_EDGE, SMALL_QUALITY);
        String contentType = format.equals("jpg") ? "image/jpeg" : "image/" + format;
        var original = new EncodedImageResponse(file.getBytes(), contentType);
        return new EncodedImageVariantsResponse(primary, small, original);
    }

    /** EXIF orientation (1-8). A missing or unreadable tag means "upright". */
    private static int orientation(MultipartFile file) {
        try (var bytes = file.getInputStream()) {
            var directory =
                    ImageMetadataReader.readMetadata(bytes)
                            .getFirstDirectoryOfType(ExifIFD0Directory.class);
            Integer value =
                    directory == null
                            ? null
                            : directory.getInteger(ExifDirectoryBase.TAG_ORIENTATION);
            return value == null ? 1 : value;
        } catch (IOException | ImageProcessingException error) {
            return 1;
        }
    }

    /** Scales to fit {@code edge}, applies the EXIF orientation and writes a JPEG. */
    private static EncodedImageResponse jpeg(
            BufferedImage source, int orientation, int edge, float quality) throws IOException {
        int w = source.getWidth();
        int h = source.getHeight();
        double scale = Math.min(1, (double) edge / Math.max(w, h));
        boolean swaps = orientation >= 5 && orientation <= 8;
        int width = Math.max(1, (int) Math.round(scale * (swaps ? h : w)));
        int height = Math.max(1, (int) Math.round(scale * (swaps ? w : h)));
        var image = new BufferedImage(width, height, BufferedImage.TYPE_INT_RGB);
        Graphics2D graphics = image.createGraphics();
        try {
            graphics.setColor(Color.WHITE);
            graphics.fillRect(0, 0, width, height);
            graphics.setRenderingHint(
                    RenderingHints.KEY_INTERPOLATION, RenderingHints.VALUE_INTERPOLATION_BICUBIC);
            graphics.scale((double) width / (swaps ? h : w), (double) height / (swaps ? w : h));
            graphics.drawImage(source, orientationTransform(orientation, w, h), null);
        } finally {
            graphics.dispose();
        }
        try {
            return new EncodedImageResponse(write(image, quality), "image/jpeg");
        } finally {
            image.flush();
        }
    }

    private static AffineTransform orientationTransform(int orientation, int w, int h) {
        return switch (orientation) {
            case 2 -> new AffineTransform(-1, 0, 0, 1, w, 0);
            case 3 -> new AffineTransform(-1, 0, 0, -1, w, h);
            case 4 -> new AffineTransform(1, 0, 0, -1, 0, h);
            case 5 -> new AffineTransform(0, 1, 1, 0, 0, 0);
            case 6 -> new AffineTransform(0, 1, -1, 0, h, 0);
            case 7 -> new AffineTransform(0, -1, -1, 0, h, w);
            case 8 -> new AffineTransform(0, -1, 1, 0, 0, w);
            default -> new AffineTransform();
        };
    }

    private static byte[] write(BufferedImage image, float quality) throws IOException {
        var buffer = new ByteArrayOutputStream();
        var writer = ImageIO.getImageWritersByFormatName("jpeg").next();
        try (var output = new MemoryCacheImageOutputStream(buffer)) {
            writer.setOutput(output);
            var parameters = writer.getDefaultWriteParam();
            parameters.setCompressionMode(ImageWriteParam.MODE_EXPLICIT);
            parameters.setCompressionQuality(quality);
            writer.write(null, new IIOImage(image, null, null), parameters);
        } finally {
            writer.dispose();
        }
        return buffer.toByteArray();
    }

    private static ApiException unsupported() {
        return ApiException.unsupportedMediaType("Supported image formats are JPEG, PNG and WebP");
    }
}
