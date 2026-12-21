package com.resourcestorage;

import static org.junit.jupiter.api.Assertions.*;

import ch.qos.logback.classic.Logger;
import ch.qos.logback.classic.spi.ILoggingEvent;
import ch.qos.logback.core.read.ListAppender;
import com.resourcestorage.config.FileProperties;
import com.resourcestorage.exception.ApiException;
import com.resourcestorage.exception.HttpErrorCode;
import com.resourcestorage.features.projectkey.models.ProjectKeyEntity;
import com.resourcestorage.features.projectkey.repository.ProjectKeyRepository;
import com.resourcestorage.features.storage.dto.request.ImageReadRequest;
import com.resourcestorage.features.storage.dto.request.UploadImageRequest;
import com.resourcestorage.features.storage.dto.request.UploadMultiRequest;
import com.resourcestorage.features.storage.mapper.StorageMapper;
import com.resourcestorage.features.storage.models.FileAsset;
import com.resourcestorage.features.storage.models.FileAssetBase64;
import com.resourcestorage.features.storage.repository.FileAssetBase64Repository;
import com.resourcestorage.features.storage.repository.FileAssetRepository;
import com.resourcestorage.features.storage.component.ImageProcessor;
import com.resourcestorage.features.storage.component.FileWriter;
import com.resourcestorage.features.storage.component.FileStore;
import com.resourcestorage.features.storage.service.impl.StorageServiceImpl;
import com.resourcestorage.features.projectkey.component.ProjectKeyGenerator;
import com.resourcestorage.features.projectkey.component.ProjectKeyGuard;
import com.resourcestorage.shared.domain.StringTrimEntityListener;
import com.resourcestorage.shared.enums.ImageSize;
import com.resourcestorage.shared.enums.StorageMode;
import com.resourcestorage.shared.enums.VariantMode;

import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.io.TempDir;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;
import org.mapstruct.factory.Mappers;
import org.slf4j.LoggerFactory;
import org.springframework.http.HttpStatus;
import org.springframework.mock.web.MockMultipartFile;
import org.springframework.transaction.support.TransactionSynchronization;
import org.springframework.transaction.support.TransactionSynchronizationManager;
import org.springframework.web.server.ResponseStatusException;

import java.awt.image.BufferedImage;
import java.io.ByteArrayInputStream;
import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.lang.reflect.InvocationHandler;
import java.lang.reflect.Proxy;
import java.nio.file.Files;
import java.nio.file.Path;
import java.time.YearMonth;
import java.time.ZoneOffset;
import java.util.ArrayList;
import java.util.Base64;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;

import javax.imageio.ImageIO;

class StorageServiceTest {
    private static final String PROJECT = "movie";

    @TempDir Path root;

    private final Map<UUID, FileAsset> saved = new LinkedHashMap<>();
    private final List<FileAssetBase64> payloads = new ArrayList<>();
    private int projectChecks;
    private boolean projectActive = true;

    @Test
    void storesAndReadsOneBase64Jpeg() throws IOException {
        var media = service(StorageMode.DATABASE);
        var uploaded = media.upload(PROJECT, new UploadImageRequest(png(), VariantMode.SMALL));
        var asset = saved(uploaded.getUrl());
        assertEquals(1, projectChecks);
        assertNull(asset.variant(ImageSize.SMALL).orElseThrow().getFileKey());
        assertEquals(asset.getPath(), uploaded.getUrl());

        var data = payloads.getFirst();
        assertEquals(ImageSize.SMALL.code(), data.getSizeCode());
        assertEquals(asset.getId(), data.getAssetId());
        String base64 = data.getBase64();
        assertFalse(base64.contains("\n"));
        var stored = media.read(new ImageReadRequest(asset.getPath(), ImageSize.MEDIUM));
        byte[] bytes = stored.getResource().getContentAsByteArray();
        assertArrayEquals(Base64.getDecoder().decode(base64), bytes);
        assertEquals("image/jpeg", stored.getContentType());
        assertEquals(asset.getId(), stored.getAssetId());
        assertEquals(bytes.length, stored.getLength());
        assertEquals(bytes.length, asset.mainBytes());
        assertFalse(asset.multiSize());
        var image = ImageIO.read(new ByteArrayInputStream(bytes));
        assertEquals(320, image.getWidth());
        assertEquals(160, image.getHeight());
        assertEquals(bytes.length, asset.variant(ImageSize.SMALL).orElseThrow().getBytes());
        assertEquals(1, asset.getVariants().size());
        try (var files = Files.list(root)) {
            assertEquals(0, files.count());
        }

        data.setBase64(" " + base64 + " ");
        new StringTrimEntityListener().trimStringFields(data);
        assertEquals(" " + base64 + " ", data.getBase64());
        payloads.clear();
        assertEquals(
                HttpStatus.NOT_FOUND,
                assertThrows(
                                ResponseStatusException.class,
                                () ->
                                        media.read(
                                                new ImageReadRequest(
                                                        asset.getPath(), ImageSize.MEDIUM)))
                        .getStatusCode());
    }

    @Test
    void reportsCorruptBase64AsUnavailableAndLogsOnlyAssetAndStoredSize() throws IOException {
        var media = service(StorageMode.DATABASE);
        var uploaded = media.upload(PROJECT, new UploadImageRequest(png(), VariantMode.SMALL));
        var asset = saved(uploaded.getUrl());
        payloads.getFirst().setBase64("!corrupt-payload!");

        var logger = (Logger) LoggerFactory.getLogger(StorageServiceImpl.class);
        var events = new ListAppender<ILoggingEvent>();
        events.start();
        logger.addAppender(events);
        try {
            var request = new ImageReadRequest(asset.getPath(), ImageSize.MEDIUM);
            var error = assertThrows(ApiException.class, () -> media.read(request));

            assertEquals(HttpStatus.SERVICE_UNAVAILABLE, error.getStatusCode());
            assertEquals(HttpErrorCode.SERVICE_UNAVAILABLE, error.code());
            assertNull(error.getCause());
            assertEquals(1, events.list.size());
            var event = events.list.getFirst();
            assertEquals(
                    "Invalid stored Base64 for asset " + asset.getId() + " size sm",
                    event.getFormattedMessage());
            assertNull(event.getThrowableProxy());
        } finally {
            logger.detachAppender(events);
            events.stop();
        }
    }

    @ParameterizedTest
    @ValueSource(
            ints = {
                TransactionSynchronization.STATUS_COMMITTED,
                TransactionSynchronization.STATUS_ROLLED_BACK,
                TransactionSynchronization.STATUS_UNKNOWN
            })
    void removesWrittenFileOnlyAfterConfirmedRollback(int status) throws IOException {
        var media = service(StorageMode.FILESYSTEM);
        TransactionSynchronizationManager.initSynchronization();
        try {
            var uploaded = media.upload(PROJECT, new UploadImageRequest(png(), VariantMode.SMALL));
            var variant = saved(uploaded.getUrl()).variant(ImageSize.SMALL).orElseThrow();
            Path file = root.resolve(variant.getFileKey());
            assertTrue(Files.isRegularFile(file));

            var synchronizations = TransactionSynchronizationManager.getSynchronizations();
            assertEquals(1, synchronizations.size());
            synchronizations.getFirst().afterCompletion(status);

            assertEquals(
                    status != TransactionSynchronization.STATUS_ROLLED_BACK,
                    Files.isRegularFile(file));
        } finally {
            TransactionSynchronizationManager.clearSynchronization();
        }
    }

    @Test
    void deleteRechecksActiveProjectBeforeChangingAsset() throws IOException {
        var media = service(StorageMode.DATABASE);
        var uploaded = media.upload(PROJECT, new UploadImageRequest(png(), VariantMode.SMALL));
        var asset = saved(uploaded.getUrl());

        projectActive = false;
        var error = assertThrows(ApiException.class, () -> media.delete(PROJECT, asset.getId()));
        assertEquals(HttpStatus.NOT_FOUND, error.getStatusCode());
        assertEquals("Media project not found", error.getReason());
        assertFalse(asset.getIsDeleted());
        assertEquals(2, projectChecks);
    }

    @Test
    void storesBatchInProjectFoldersAndSoftDeletesAssets() throws IOException {
        var media = service(StorageMode.FILESYSTEM);
        TransactionSynchronizationManager.initSynchronization();
        try {
            var input = png(2000, 320);
            var multi = media.uploadMulti(PROJECT, new UploadMultiRequest(input));
            var other = media.uploadMulti(PROJECT, new UploadMultiRequest(input));
            assertEquals(2, projectChecks);
            var first = saved(multi.getUrls().get("md").split("\\?")[0]);
            var second = saved(other.getUrls().get("md").split("\\?")[0]);
            var month = YearMonth.from(first.getCreatedAt().atZone(ZoneOffset.UTC));
            String key = PROJECT + "/" + month + "/" + first.getId() + "/md.jpg";
            assertEquals(key, first.variant(ImageSize.MEDIUM).orElseThrow().getFileKey());
            assertEquals(3, first.getVariants().size());
            assertTrue(first.multiSize());
            assertEquals(first.getPath() + "?size=sm", multi.getUrls().get("sm"));
            assertEquals(first.getPath() + "?size=md", multi.getUrls().get("md"));
            assertEquals(first.getPath() + "?size=o", multi.getUrls().get("o"));
            assertNull(multi.getUrl());
            assertEquals(
                    "/media/" + key.substring(0, key.length() - "/md.jpg".length()),
                    first.getPath());
            assertEquals(0, payloads.size()); // file mode keeps no base64 rows

            Path file = root.resolve(key);
            var request = new ImageReadRequest(first.getPath(), ImageSize.SMALL);
            var medium = media.read(new ImageReadRequest(first.getPath(), ImageSize.MEDIUM));
            assertArrayEquals(
                    Files.readAllBytes(file), medium.getResource().getContentAsByteArray());
            var small = media.read(request);
            assertEquals(320, ImageIO.read(small.getResource().getInputStream()).getWidth());
            var largeImage = ImageIO.read(medium.getResource().getInputStream());
            assertEquals(1600, largeImage.getWidth());
            assertEquals(256, largeImage.getHeight());
            var original = media.read(new ImageReadRequest(first.getPath(), ImageSize.ORIGINAL));
            assertEquals("image/png", original.getContentType());
            assertEquals(
                    small.getLength(), first.variant(ImageSize.SMALL).orElseThrow().getBytes());
            assertEquals(
                    medium.getLength(), first.variant(ImageSize.MEDIUM).orElseThrow().getBytes());
            assertEquals(
                    original.getLength(),
                    first.variant(ImageSize.ORIGINAL).orElseThrow().getBytes());
            assertArrayEquals(input.getBytes(), original.getResource().getContentAsByteArray());

            assertEquals(first.getId(), media.delete(PROJECT, first.getId()).getId());
            assertTrue(first.getIsDeleted());
            assertEquals(3, projectChecks);
            assertTrue(Files.isRegularFile(file));
            assertEquals(
                    HttpStatus.NOT_FOUND,
                    assertThrows(ResponseStatusException.class, () -> media.read(request))
                            .getStatusCode());
            assertFalse(second.getIsDeleted());

            var deleted = media.deleteAll(PROJECT);
            assertEquals(1, deleted.getQueued());
            assertEquals(second.getId(), deleted.getItems().getFirst().getId());
            assertTrue(second.getIsDeleted());
            assertTrue(
                    Files.isRegularFile(
                            root.resolve(
                                    second.variant(ImageSize.MEDIUM).orElseThrow().getFileKey())));
            assertEquals(0, media.deleteAll(PROJECT).getQueued());
        } finally {
            TransactionSynchronizationManager.getSynchronizations()
                    .forEach(
                            action ->
                                    action.afterCompletion(
                                            TransactionSynchronization.STATUS_COMMITTED));
            TransactionSynchronizationManager.clearSynchronization();
        }
    }

    private FileAsset saved(String path) {
        return saved.values().stream()
                .filter(asset -> asset.getPath().equals(path))
                .findFirst()
                .orElseThrow();
    }

    private StorageServiceImpl service(StorageMode mode) {
        var config = new FileProperties(PROJECT, null, mode, root, 10, 1_000_000);
        var projects =
                repository(
                        ProjectKeyRepository.class,
                        (proxy, method, args) -> {
                            assertArrayEquals(new Object[] {PROJECT, "ACTIVE"}, args);
                            return switch (method.getName()) {
                                case "findByCodeAndIsDeletedFalseAndStatus" -> {
                                    projectChecks++;
                                    yield projectActive
                                            ? Optional.of(new ProjectKeyEntity())
                                            : Optional.empty();
                                }
                                default ->
                                        throw new AssertionError(
                                                "Unexpected project operation " + method.getName());
                            };
                        });
        var assets =
                repository(
                        FileAssetRepository.class,
                        (proxy, method, args) -> {
                            return switch (method.getName()) {
                                case "save", "saveAndFlush" -> {
                                    var asset = (FileAsset) args[0];
                                    saved.put(asset.getId(), asset);
                                    yield asset;
                                }
                                case "findByPathAndIsDeletedFalse" ->
                                        saved.values().stream()
                                                .filter(
                                                        asset ->
                                                                !asset.getIsDeleted()
                                                                        && asset.getPath()
                                                                                .equals(args[0]))
                                                .findFirst();
                                case "existsByPathAndProjectAndIsDeletedFalse" ->
                                        saved.values().stream()
                                                .anyMatch(
                                                        asset ->
                                                                !asset.getIsDeleted()
                                                                        && asset.getPath()
                                                                                .equals(args[0])
                                                                        && asset.getProject()
                                                                                .equals(args[1]));
                                case "findByIdAndProjectAndIsDeletedFalse" ->
                                        Optional.ofNullable(saved.get(args[0]))
                                                .filter(
                                                        asset ->
                                                                !asset.getIsDeleted()
                                                                        && asset.getProject()
                                                                                .equals(args[1]));
                                case "findAllByProjectAndIsDeletedFalseOrderByPath" ->
                                        saved.values().stream()
                                                .filter(
                                                        asset ->
                                                                !asset.getIsDeleted()
                                                                        && asset.getProject()
                                                                                .equals(args[0]))
                                                .toList();
                                default ->
                                        throw new AssertionError(
                                                "Unexpected asset operation " + method.getName());
                            };
                        });
        var data =
                repository(
                        FileAssetBase64Repository.class,
                        (proxy, method, args) -> {
                            return switch (method.getName()) {
                                case "save" -> {
                                    var payload = (FileAssetBase64) args[0];
                                    assertTrue(
                                            saved.values().stream()
                                                    .anyMatch(
                                                            asset ->
                                                                    asset.getId()
                                                                            .equals(
                                                                                    payload
                                                                                            .getAssetId())));
                                    payloads.add(payload);
                                    yield payload;
                                }
                                case "base64" ->
                                        payloads.stream()
                                                .filter(
                                                        payload ->
                                                                payload.getAssetId().equals(args[0])
                                                                        && payload.getSizeCode()
                                                                                .equals(args[1]))
                                                .findFirst()
                                                .map(FileAssetBase64::getBase64);
                                default ->
                                        throw new AssertionError(
                                                "Unexpected payload operation " + method.getName());
                            };
                        });
        var files = new FileStore(config);
        var mapper = Mappers.getMapper(StorageMapper.class);
        var writer = new FileWriter(assets, data, config, files, mapper);
        return new StorageServiceImpl(
                new ProjectKeyGuard(projects, new ProjectKeyGenerator()),
                assets,
                data,
                files,
                writer,
                new ImageProcessor(config),
                mapper);
    }

    private static <T> T repository(Class<T> type, InvocationHandler handler) {
        return type.cast(
                Proxy.newProxyInstance(type.getClassLoader(), new Class<?>[] {type}, handler));
    }

    private static MockMultipartFile png() throws IOException {
        return png(640, 320);
    }

    private static MockMultipartFile png(int width, int height) throws IOException {
        var output = new ByteArrayOutputStream();
        ImageIO.write(new BufferedImage(width, height, BufferedImage.TYPE_INT_ARGB), "png", output);
        return new MockMultipartFile("file", "poster.png", "image/png", output.toByteArray());
    }
}
