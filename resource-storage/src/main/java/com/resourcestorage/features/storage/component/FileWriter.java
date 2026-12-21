package com.resourcestorage.features.storage.component;

import com.resourcestorage.config.FileProperties;
import com.resourcestorage.features.storage.dto.response.EncodedImageResponse;
import com.resourcestorage.features.storage.dto.response.EncodedImageVariantsResponse;
import com.resourcestorage.features.storage.dto.response.UploadResponse;
import com.resourcestorage.features.storage.mapper.StorageMapper;
import com.resourcestorage.features.storage.models.FileAsset;
import com.resourcestorage.features.storage.models.FileAssetData;
import com.resourcestorage.features.storage.models.FileVariant;
import com.resourcestorage.features.storage.repository.FileAssetDataRepository;
import com.resourcestorage.features.storage.repository.FileAssetRepository;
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
import java.util.LinkedHashMap;
import java.util.Objects;
import java.util.UUID;

/** Saves an encoded image: the asset row, its bytes (file or database) and its variants. */
@Component
@RequiredArgsConstructor
@Slf4j
public class FileWriter {

    private final FileAssetRepository assets;
    private final FileAssetDataRepository assetData;
    private final FileProperties config;
    private final FileStore files;
    private final StorageMapper mapper;
    private final PublicUrl publicUrl;

    public UploadResponse store(
            String project,
            MultipartFile file,
            EncodedImageVariantsResponse images,
            boolean batch,
            boolean smallOnly) {
        var primary = images.getPrimary();
        UUID id = UUID.randomUUID();
        Instant created = Instant.now();

        // Public path: /media/{project}/{yyyy-MM}/{id}
        // File mode: that same path is one folder holding one file per size
        String month = YearMonth.from(created.atZone(ZoneOffset.UTC)).toString();
        String prefix = project + "/" + month + "/" + id;

        // Keep the original name readable but safe
        String filename =
                Objects.toString(file.getOriginalFilename(), "image")
                        .replaceAll("[^\\p{L}\\p{N}. _-]", "_");
        if (filename.length() > 200) {
            filename = filename.substring(0, 200);
        }

        // File mode writes files; database mode keeps base64 in file_asset_data
        boolean database = config.getStorageMode() == StorageMode.DATABASE;

        // Every stored size goes into one JSON column
        var variants = new LinkedHashMap<String, FileVariant>();
        ImageSize mainSize = smallOnly ? ImageSize.SMALL : ImageSize.MEDIUM;
        variants.put(mainSize.code(), variant(primary, database ? null : writeFile(prefix + "/" + mainSize.code() + ".jpg", primary.getBytes())));

        // Batch uploads keep three sizes: small, medium and original
        if (batch) {
            var small = images.getSmall();
            var original = images.getOriginal();
            variants.put(ImageSize.SMALL.code(), variant(small, database ? null : writeFile(prefix + "/sm.jpg", small.getBytes())));
            variants.put(ImageSize.ORIGINAL.code(), variant(original, database ? null : writeFile(prefix + "/original", original.getBytes())));
        }

        // Asset row
        var asset = new FileAsset();
        asset.setId(id);
        asset.setCreatedAt(created);
        asset.setProject(project);
        asset.setFilename(filename);
        asset.setPath("/media/" + prefix);
        asset.setBytes(primary.getBytes().length);
        asset.setVariants(variants);

        var saved = assets.saveAndFlush(asset);

        // Base64 text row, only for database storage
        if (database) {
            var data = new FileAssetData();
            data.setId(saved.getId());
            data.setCreatedAt(created);
            data.setBase64Data(base64(primary.getBytes()));

            if (batch) {
                data.setSmallBase64Data(base64(images.getSmall().getBytes()));
                data.setOriginalBase64Data(base64(images.getOriginal().getBytes()));
            }

            assetData.save(data);
        }

        return mapper.toUpload(saved, batch, publicUrl.base());
    }

    private static FileVariant variant(EncodedImageResponse image, String fileKey) {
        return new FileVariant(image.getBytes().length, image.getContentType(), fileKey);
    }

    private String writeFile(String fileKey, byte[] bytes) {
        try {
            files.write(fileKey, bytes);
            removeOnRollback(fileKey);
            return fileKey;
        } catch (IOException error) {
            throw FileStore.storageError(error);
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
