package com.resourcestorage.features.storage.component;

import com.resourcestorage.config.FileProperties;
import com.resourcestorage.exception.ApiException;
import com.resourcestorage.features.storage.dto.response.EncodedImageResponse;
import com.resourcestorage.features.storage.dto.response.EncodedImageVariantsResponse;
import com.resourcestorage.features.storage.dto.response.UploadResponse;
import com.resourcestorage.features.storage.mapper.StorageMapper;
import com.resourcestorage.features.storage.models.FileAsset;
import com.resourcestorage.features.storage.models.FileAsset.Variant;
import com.resourcestorage.features.storage.models.FileAssetBase64;
import com.resourcestorage.features.storage.repository.FileAssetBase64Repository;
import com.resourcestorage.features.storage.repository.FileAssetRepository;
import com.resourcestorage.shared.constant.ImageFormats;
import com.resourcestorage.shared.constant.Limits;
import com.resourcestorage.shared.constant.Patterns;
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
import java.util.EnumMap;
import java.util.LinkedHashMap;
import java.util.Objects;
import java.util.UUID;

/** Saves an encoded image: the asset row, its bytes (file or database) and its variants. */
@Component
@RequiredArgsConstructor
@Slf4j
public class FileWriter {

    private final FileAssetRepository assets;
    private final FileAssetBase64Repository assetBase64;
    private final FileProperties config;
    private final FileStore files;
    private final StorageMapper mapper;

    /** Saves one image: a single size, or all sizes (sm, md, o) when {@code multiSize} is true. */
    public UploadResponse store(
            String project,
            MultipartFile file,
            EncodedImageVariantsResponse images,
            boolean multiSize,
            boolean smallOnly) {
        UUID id = UUID.randomUUID();
        Instant created = Instant.now();

        // Public path: /media/{project}/{yyyy-MM}/{id}
        // File mode: that same path is one folder holding one file per size
        String month = YearMonth.from(created.atZone(ZoneOffset.UTC)).toString();
        String prefix = project + "/" + month + "/" + id;

        // File mode writes files; database mode keeps base64 in file_asset_base64
        boolean database = config.getStorageMode() == StorageMode.DATABASE;

        // Every size to store, in order
        var sizes = new EnumMap<ImageSize, EncodedImageResponse>(ImageSize.class);
        sizes.put(smallOnly ? ImageSize.SMALL : ImageSize.MEDIUM, images.getPrimary());
        if (multiSize) {
            sizes.put(ImageSize.SMALL, images.getSmall());
            sizes.put(ImageSize.ORIGINAL, images.getOriginal());
        }

        // One JSON entry per size (file mode adds where the file is)
        var variants = new LinkedHashMap<String, Variant>();
        sizes.forEach(
                (size, image) -> {
                    byte[] bytes = image.getBytes();
                    String fileKey =
                            database ? null : writeFile(prefix + "/" + fileName(size), bytes);
                    variants.put(
                            size.code(),
                            new Variant(bytes.length, image.getContentType(), fileKey));
                });

        // Asset row: one record per image
        var asset = new FileAsset();
        asset.setId(id);
        asset.setCreatedAt(created);
        asset.setProject(project);
        asset.setFilename(cleanFilename(file.getOriginalFilename()));
        asset.setPath("/media/" + prefix);
        asset.setVariants(variants);

        var saved = assets.saveAndFlush(asset);

        // Database mode: one base64 row per size
        if (database) {
            sizes.forEach((size, image) -> assetBase64.save(base64Row(id, created, size, image)));
        }

        return mapper.toUpload(saved, multiSize);
    }

    private static FileAssetBase64 base64Row(
            UUID assetId, Instant created, ImageSize size, EncodedImageResponse image) {
        var data = new FileAssetBase64();
        data.setId(UUID.randomUUID());
        data.setCreatedAt(created);
        data.setAssetId(assetId);
        data.setSizeCode(size.code());
        data.setBase64(Base64.getEncoder().encodeToString(image.getBytes()));
        return data;
    }

    /** sm.jpg, md.jpg and o (the original keeps its own format). */
    private static String fileName(ImageSize size) {
        return size == ImageSize.ORIGINAL ? size.code() : size.code() + ImageFormats.JPG_SUFFIX;
    }

    /** Keep the original name readable but safe. */
    private static String cleanFilename(String original) {
        String name = Objects.toString(original, "image").replaceAll(Patterns.UNSAFE_FILENAME_CHARS, "_");

        return name.length() > Limits.FILENAME_MAX ? name.substring(0, Limits.FILENAME_MAX) : name;
    }

    private String writeFile(String fileKey, byte[] bytes) {
        try {
            files.write(fileKey, bytes);
            removeOnRollback(fileKey);
            return fileKey;
        } catch (IOException error) {
            throw ApiException.storageUnavailable(error);
        }
    }

    private void removeOnRollback(String key) {
        TransactionSynchronizationManager.registerSynchronization(
                new TransactionSynchronization() {
                    @Override
                    public void afterCompletion(int status) {
                        if (status == STATUS_ROLLED_BACK) {
                            try {
                                files.remove(key);
                            } catch (IOException error) {
                                log.warn("Media rollback cleanup failed for {}", key, error);
                            }
                        }
                    }
                });
    }
}
