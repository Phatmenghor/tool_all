package com.resourcestorage.features.storage.component;

import com.resourcestorage.config.MediaProperties;
import com.resourcestorage.features.storage.dto.response.EncodedImageResponse;
import com.resourcestorage.features.storage.dto.response.EncodedImageVariantsResponse;
import com.resourcestorage.features.storage.dto.response.UploadResponse;
import com.resourcestorage.features.storage.mapper.StorageMapper;
import com.resourcestorage.features.storage.models.MediaAsset;
import com.resourcestorage.features.storage.models.MediaAssetData;
import com.resourcestorage.features.storage.repository.MediaAssetDataRepository;
import com.resourcestorage.features.storage.repository.MediaAssetRepository;
import com.resourcestorage.shared.enums.ImageSize;
import com.resourcestorage.shared.enums.StorageMode;

import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;

import org.springframework.stereotype.Component;
import org.springframework.transaction.support.TransactionSynchronization;
import org.springframework.transaction.support.TransactionSynchronizationManager;
import org.springframework.web.multipart.MultipartFile;

import java.io.IOException;
import java.time.Instant;
import java.time.YearMonth;
import java.time.ZoneOffset;
import java.util.Base64;
import java.util.Objects;
import java.util.UUID;

/** Saves an encoded image: the asset row, its bytes (file or database) and its variants. */
@Component
@RequiredArgsConstructor
@Slf4j
public class MediaAssetWriter {

    private final MediaAssetRepository assets;
    private final MediaAssetDataRepository assetData;
    private final MediaProperties config;
    private final MediaFiles files;
    private final StorageMapper mapper;

    public UploadResponse store(
            String project,
            MultipartFile file,
            EncodedImageVariantsResponse images,
            boolean batch,
            boolean smallOnly) {
        var primary = images.getPrimary();
        byte[] bytes = primary.getBytes();
        UUID id = UUID.randomUUID();
        Instant created = Instant.now();

        // Public path: /media/{project}/{yyyy-MM}/{id}
        String month = YearMonth.from(created.atZone(ZoneOffset.UTC)).toString();
        String prefix = project + "/" + month + "/" + id;

        // Keep the original name readable but safe
        String filename =
                Objects.toString(file.getOriginalFilename(), "image")
                        .replaceAll("[^\\p{L}\\p{N}. _-]", "_");
        if (filename.length() > 200) {
            filename = filename.substring(0, 200);
        }

        // Asset row
        var asset = new MediaAsset();
        asset.setId(id);
        asset.setCreatedAt(created);
        asset.setProject(project);
        asset.setFilename(filename);
        asset.setPath("/media/" + prefix);
        asset.setContentType(primary.getContentType());
        asset.setBytes(bytes.length);
        storeDimensions(asset, smallOnly ? ImageSize.SMALL : ImageSize.MEDIUM, primary);

        // Batch uploads keep three versions: small, large and original
        if (batch) {
            storeDimensions(asset, ImageSize.SMALL, images.getSmall());
            storeDimensions(asset, ImageSize.ORIGINAL, images.getOriginal());
        }

        // File mode writes a file; database mode keeps the bytes in media_asset_data
        boolean database = config.getStorageMode() == StorageMode.DATABASE;
        if (!database) asset.setFileKey(writeFile(prefix + ".jpg", bytes));

        var saved = database || batch ? assets.saveAndFlush(asset) : assets.save(asset);

        // Extra payload row: database bytes and/or batch variants
        if (database || batch) {
            var data = new MediaAssetData();
            data.setId(saved.getId());
            data.setCreatedAt(created);
            if (database) data.setBase64Data(base64(bytes));

            if (batch) {
                data.setOriginalContentType(images.getOriginal().getContentType());
                if (database) {
                    data.setSmallBase64Data(base64(images.getSmall().getBytes()));
                    data.setOriginalBase64Data(base64(images.getOriginal().getBytes()));
                } else {
                    data.setSmallFileKey(writeFile(prefix + "-small.jpg", images.getSmall().getBytes()));
                    data.setOriginalFileKey(writeFile(prefix + "-original", images.getOriginal().getBytes()));
                }
            }
            assetData.save(data);
        }

        return mapper.toUpload(saved, batch);
    }

    private static void storeDimensions(MediaAsset asset, ImageSize size, EncodedImageResponse image) {
        long bytes = image.getBytes().length;
        switch (size) {
            case SMALL -> {
                asset.setSmallBytes(bytes);
                asset.setSmallWidth(image.getWidth());
                asset.setSmallHeight(image.getHeight());
            }
            case MEDIUM -> {
                asset.setMediumBytes(bytes);
                asset.setMediumWidth(image.getWidth());
                asset.setMediumHeight(image.getHeight());
            }
            case ORIGINAL -> {
                asset.setOriginalBytes(bytes);
                asset.setOriginalWidth(image.getWidth());
                asset.setOriginalHeight(image.getHeight());
            }
        }
    }

    private String writeFile(String fileKey, byte[] bytes) {
        try {
            files.write(fileKey, bytes);
            removeOnRollback(fileKey);
            return fileKey;
        } catch (IOException error) {
            throw MediaFiles.storageError(error);
        }
    }

    private static String base64(byte[] bytes) {
        return Base64.getEncoder().encodeToString(bytes);
    }

    private void removeOnRollback(String key) {
        TransactionSynchronizationManager.registerSynchronization(
                new TransactionSynchronization() {
                    @Override
                    public void afterCompletion(int status) {
                        if (status != STATUS_COMMITTED) {
                            try {
                                files.remove(key);
                            } catch (IOException error) {
                                log.warn("Media rollback cleanup failed");
                            }
                        }
                    }
                });
    }
}
