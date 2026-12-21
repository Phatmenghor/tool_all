package com.resourcestorage;

import static org.junit.jupiter.api.Assertions.assertArrayEquals;
import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertThrows;

import com.resourcestorage.config.FileProperties;
import com.resourcestorage.exception.ApiException;
import com.resourcestorage.exception.HttpErrorCode;
import com.resourcestorage.features.storage.component.ImageProcessor;
import com.resourcestorage.shared.enums.StorageMode;
import com.resourcestorage.shared.enums.VariantMode;

import org.junit.jupiter.api.Test;
import org.springframework.http.HttpStatus;
import org.springframework.mock.web.MockMultipartFile;

import java.awt.image.BufferedImage;
import java.io.ByteArrayInputStream;
import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.lang.reflect.Field;
import java.nio.file.Path;
import java.util.Arrays;
import java.util.concurrent.Semaphore;

import javax.imageio.ImageIO;

class ImageProcessorTest {

    private final ImageProcessor processor = processor(1, 1_000_000);

    private static ImageProcessor processor(int maxUploadMb, long maxPixels) {
        return new ImageProcessor(
                new FileProperties(
                        "movie", null, StorageMode.DATABASE, Path.of("."), maxUploadMb, maxPixels));
    }

    @Test
    void smallModeFitsTheSmallEdge() throws IOException {
        var image = decode(processor.encode(image(640, 320, "png"), VariantMode.SMALL).getBytes());

        assertEquals(320, image.getWidth());
        assertEquals(160, image.getHeight());
    }

    @Test
    void mainModeKeepsImagesThatAreAlreadySmallEnough() throws IOException {
        var encoded = processor.encode(image(640, 320, "png"), VariantMode.BOTH);
        var image = decode(encoded.getBytes());

        assertEquals("image/jpeg", encoded.getContentType());
        assertEquals(640, image.getWidth());
        assertEquals(320, image.getHeight());
    }

    @Test
    void mainModeScalesLargeImagesDownToTheLargeEdge() throws IOException {
        var large = processor(1, 10_000_000);
        var image = decode(large.encode(image(2000, 1000, "png"), VariantMode.BOTH).getBytes());

        assertEquals(1600, image.getWidth());
        assertEquals(800, image.getHeight());
    }

    @Test
    void batchReturnsMainSmallAndTheUntouchedOriginal() throws IOException {
        var upload = image(640, 320, "png");

        var batch = processor.encodeBatch(upload);

        assertEquals(640, decode(batch.getPrimary().getBytes()).getWidth());
        assertEquals(320, decode(batch.getSmall().getBytes()).getWidth());
        assertArrayEquals(upload.getBytes(), batch.getOriginal().getBytes());
        assertEquals("image/png", batch.getOriginal().getContentType());
    }

    @Test
    void rejectsAnEmptyFile() {
        var empty = new MockMultipartFile("file", "a.png", "image/png", new byte[0]);

        var error =
                assertThrows(ApiException.class, () -> processor.encode(empty, VariantMode.BOTH));

        assertEquals(HttpStatus.BAD_REQUEST, error.getStatusCode());
    }

    @Test
    void rejectsAFileOverTheUploadLimit() {
        var big = new MockMultipartFile("file", "a.png", "image/png", new byte[1024 * 1024 + 1]);

        var error = assertThrows(ApiException.class, () -> processor.encode(big, VariantMode.BOTH));

        assertEquals(HttpStatus.PAYLOAD_TOO_LARGE, error.getStatusCode());
        assertEquals(HttpErrorCode.UPLOAD_TOO_LARGE, error.code());
    }

    @Test
    void rejectsBytesThatAreNotAnImage() {
        var text = new MockMultipartFile("file", "a.png", "image/png", "not an image".getBytes());

        var error =
                assertThrows(ApiException.class, () -> processor.encode(text, VariantMode.BOTH));

        assertEquals(HttpStatus.UNSUPPORTED_MEDIA_TYPE, error.getStatusCode());
    }

    @Test
    void rejectsImageFormatsThatAreNotAllowed() throws IOException {
        var error =
                assertThrows(
                        ApiException.class,
                        () -> processor.encode(image(16, 16, "gif"), VariantMode.BOTH));

        assertEquals(HttpStatus.UNSUPPORTED_MEDIA_TYPE, error.getStatusCode());
    }

    @Test
    void rejectsImagesWithTooManyPixels() throws IOException {
        var small = processor(1, 100);

        var error =
                assertThrows(
                        ApiException.class,
                        () -> small.encode(image(64, 64, "png"), VariantMode.BOTH));

        assertEquals(HttpStatus.PAYLOAD_TOO_LARGE, error.getStatusCode());
    }

    @Test
    void reportsCorruptImagesAsUnprocessable() throws IOException {
        byte[] whole = image(256, 256, "png").getBytes();
        var truncated =
                new MockMultipartFile(
                        "file", "a.png", "image/png", Arrays.copyOf(whole, whole.length / 2));

        var error =
                assertThrows(
                        ApiException.class, () -> processor.encode(truncated, VariantMode.BOTH));

        assertEquals(HttpStatus.UNPROCESSABLE_ENTITY, error.getStatusCode());
        assertNotNull(error.getCause());
    }

    @Test
    void answersTooManyRequestsWhenAllSlotsAreBusy() throws Exception {
        Field field = ImageProcessor.class.getDeclaredField("slots");
        field.setAccessible(true);
        var slots = (Semaphore) field.get(processor);
        int held = slots.drainPermits();
        try {
            var error =
                    assertThrows(
                            ApiException.class,
                            () -> processor.encode(image(16, 16, "png"), VariantMode.BOTH));

            assertEquals(HttpStatus.TOO_MANY_REQUESTS, error.getStatusCode());
        } finally {
            slots.release(held);
        }
        // The slot is free again, so the next upload works
        assertNotNull(processor.encode(image(16, 16, "png"), VariantMode.BOTH));
    }

    @Test
    void releasesTheSlotAfterAFailedUpload() {
        var text = new MockMultipartFile("file", "a.png", "image/png", "nope".getBytes());

        for (int attempt = 0; attempt < 5; attempt++) {
            var error =
                    assertThrows(
                            ApiException.class, () -> processor.encode(text, VariantMode.BOTH));
            assertEquals(HttpStatus.UNSUPPORTED_MEDIA_TYPE, error.getStatusCode());
        }
    }

    private static BufferedImage decode(byte[] bytes) throws IOException {
        var image = ImageIO.read(new ByteArrayInputStream(bytes));
        assertNotNull(image);
        return image;
    }

    private static MockMultipartFile image(int width, int height, String format)
            throws IOException {
        var output = new ByteArrayOutputStream();
        var type = format.equals("png") ? BufferedImage.TYPE_INT_ARGB : BufferedImage.TYPE_INT_RGB;
        ImageIO.write(new BufferedImage(width, height, type), format, output);
        return new MockMultipartFile(
                "file", "x." + format, "image/" + format, output.toByteArray());
    }
}
