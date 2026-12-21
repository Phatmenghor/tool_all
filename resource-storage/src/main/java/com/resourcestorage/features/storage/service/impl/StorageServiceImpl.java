package com.resourcestorage.features.storage.service.impl;

import com.resourcestorage.exception.ApiException;
import com.resourcestorage.features.projectkey.component.ProjectKeyGuard;
import com.resourcestorage.features.storage.component.ImageProcessor;
import com.resourcestorage.features.storage.component.FileStore;
import com.resourcestorage.features.storage.component.FileWriter;
import com.resourcestorage.features.storage.dto.request.ImageReadRequest;
import com.resourcestorage.features.storage.dto.request.UploadImageRequest;
import com.resourcestorage.features.storage.dto.request.UploadMultiRequest;
import com.resourcestorage.features.storage.dto.response.AssetResponse;
import com.resourcestorage.features.storage.dto.response.DeletedAssetsResponse;
import com.resourcestorage.features.storage.dto.response.EncodedImageVariantsResponse;
import com.resourcestorage.features.storage.dto.response.StoredImageResponse;
import com.resourcestorage.features.storage.dto.response.UploadResponse;
import com.resourcestorage.features.storage.mapper.StorageMapper;
import com.resourcestorage.features.storage.repository.FileAssetBase64Repository;
import com.resourcestorage.features.storage.repository.FileAssetRepository;
import com.resourcestorage.features.storage.service.StorageService;
import com.resourcestorage.shared.enums.ImageSize;
import com.resourcestorage.shared.enums.VariantMode;

import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;

import org.springframework.core.io.ByteArrayResource;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.io.IOException;
import java.nio.file.NoSuchFileException;
import java.util.Base64;
import java.util.UUID;

@Service
@RequiredArgsConstructor
@Slf4j
public class StorageServiceImpl implements StorageService {

    private static final String IMAGE_NOT_FOUND = "Image not found";

    private final ProjectKeyGuard projectKeys;
    private final FileAssetRepository assets;
    private final FileAssetBase64Repository assetBase64;
    private final FileStore files;
    private final FileWriter writer;
    private final ImageProcessor processor;
    private final StorageMapper mapper;

    @Override
    @Transactional
    public UploadResponse upload(String project, UploadImageRequest request) {
        // Lock the project so it cannot be disabled mid-upload
        projectKeys.lockActive(project);

        var compressed = processor.encode(request.getFile(), request.getVariants());
        return writer.store(
                project,
                request.getFile(),
                new EncodedImageVariantsResponse(compressed, null, null),
                false,
                request.getVariants() == VariantMode.SMALL);
    }

    @Override
    @Transactional
    public UploadResponse uploadMulti(String project, UploadMultiRequest request) {
        // Lock the project so it cannot be disabled mid-upload
        projectKeys.lockActive(project);

        var file = request.getFile();

        // One image, three sizes: sm, md and o
        return writer.store(project, file, processor.encodeBatch(file), true, false);
    }

    @Override
    @Transactional(readOnly = true)
    public StoredImageResponse read(ImageReadRequest request) {
        var asset =
                assets.findByPathAndIsDeletedFalse(request.getPath())
                        .orElseThrow(() -> ApiException.notFound(IMAGE_NOT_FOUND));

        // Original is only served when it was stored; other sizes fall back to the main image
        ImageSize size = request.getSize();
        if (asset.variant(size).isEmpty()) {
            if (size == ImageSize.ORIGINAL) {
                throw ApiException.notFound("Original image not found");
            }
            size = asset.mainSize();
        }

        var variant = asset.variant(size).orElseThrow(() -> ApiException.notFound(IMAGE_NOT_FOUND));

        try {
            byte[] bytes =
                    variant.getFileKey() != null
                            ? files.read(variant.getFileKey())
                            : readBase64(asset.getId(), size.code());

            return image(asset.getId(), variant.getContentType(), bytes);
        } catch (NoSuchFileException error) {
            throw ApiException.notFound(IMAGE_NOT_FOUND);
        } catch (IOException error) {
            throw ApiException.storageUnavailable(error);
        }
    }

    private byte[] readBase64(UUID assetId, String sizeCode) {
        String encoded =
                assetBase64
                        .base64(assetId, sizeCode)
                        .orElseThrow(() -> ApiException.notFound(IMAGE_NOT_FOUND));
        try {
            return Base64.getDecoder().decode(encoded);
        } catch (IllegalArgumentException error) {
            log.error("Invalid stored Base64 for asset {} size {}", assetId, sizeCode);
            throw ApiException.storageUnavailable(null);
        }
    }

    @Override
    @Transactional
    public AssetResponse delete(String project, UUID id) {
        projectKeys.lockActive(project);

        var asset =
                assets.findByIdAndProjectAndIsDeletedFalse(id, project)
                        .orElseThrow(() -> ApiException.notFound(IMAGE_NOT_FOUND));

        asset.setIsDeleted(true);

        return mapper.toResponse(asset);
    }

    @Override
    @Transactional
    public DeletedAssetsResponse deleteAll(String project) {
        var activeAssets = assets.findAllByProjectAndIsDeletedFalseOrderByPath(project);
        activeAssets.forEach(asset -> asset.setIsDeleted(true));

        return new DeletedAssetsResponse(
                activeAssets.size(), activeAssets.stream().map(mapper::toResponse).toList());
    }

    private static StoredImageResponse image(UUID id, String type, byte[] bytes) {
        return new StoredImageResponse(type, bytes.length, id, new ByteArrayResource(bytes));
    }
}
