package com.resourcestorage.features.storage.service.impl;

import com.resourcestorage.config.MediaProperties;
import com.resourcestorage.exception.ApiException;
import com.resourcestorage.exception.HttpErrorCode;
import com.resourcestorage.features.projectkey.component.ProjectKeyGuard;
import com.resourcestorage.features.storage.component.ImageProcessor;
import com.resourcestorage.features.storage.component.MediaFiles;
import com.resourcestorage.features.storage.component.MediaAssetWriter;
import com.resourcestorage.features.storage.dto.filter.AssetFilterRequest;
import com.resourcestorage.features.storage.dto.request.ImageReadRequest;
import com.resourcestorage.features.storage.dto.request.UploadImageRequest;
import com.resourcestorage.features.storage.dto.request.UploadImagesRequest;
import com.resourcestorage.features.storage.dto.response.AssetResponse;
import com.resourcestorage.features.storage.dto.response.DeletedAssetsResponse;
import com.resourcestorage.features.storage.dto.response.EncodedImageVariantsResponse;
import com.resourcestorage.features.storage.dto.response.StoredImageResponse;
import com.resourcestorage.features.storage.dto.response.UploadResponse;
import com.resourcestorage.features.storage.mapper.StorageMapper;
import com.resourcestorage.features.storage.repository.MediaAssetDataRepository;
import com.resourcestorage.features.storage.repository.MediaAssetRepository;
import com.resourcestorage.features.storage.service.StorageService;
import com.resourcestorage.features.storage.specification.StorageSpecification;
import com.resourcestorage.shared.dto.PaginationResponse;
import com.resourcestorage.shared.enums.ImageSize;
import com.resourcestorage.shared.enums.VariantMode;
import com.resourcestorage.shared.mapper.PaginationMapper;
import com.resourcestorage.shared.pagination.PaginationUtils;

import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;

import org.springframework.core.io.ByteArrayResource;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.io.IOException;
import java.nio.file.NoSuchFileException;
import java.util.Base64;
import java.util.List;
import java.util.Map;
import java.util.UUID;

@Service
@RequiredArgsConstructor
@Slf4j
public class StorageServiceImpl implements StorageService {

    private final ProjectKeyGuard projectKeys;
    private final MediaAssetRepository assets;
    private final MediaAssetDataRepository assetData;
    private final MediaProperties config;
    private final MediaFiles files;
    private final MediaAssetWriter writer;
    private final ImageProcessor processor;
    private final StorageMapper mapper;
    private final PaginationMapper pagination;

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
    public List<UploadResponse> uploadAll(String project, UploadImagesRequest request) {
        var incoming = request.getFiles();

        // Reject oversize batches before any work is done
        if (incoming.size() > config.getMaxBatch()) {
            String message = "Upload at most " + config.getMaxBatch() + " images at a time";
            throw new ApiException(
                    HttpStatus.BAD_REQUEST,
                    HttpErrorCode.VALIDATION_FAILED,
                    message,
                    Map.of("files", message));
        }

        // Lock the project so it cannot be disabled mid-upload
        projectKeys.lockActive(project);

        return incoming.stream()
                .map(file -> writer.store(project, file, processor.encodeBatch(file), true, false))
                .toList();
    }

    @Override
    @Transactional(readOnly = true)
    public StoredImageResponse read(ImageReadRequest request) {
        var asset =
                assets.findByPathAndIsDeletedFalse(request.getPath())
                        .orElseThrow(() -> ApiException.notFound("Image not found"));

        try {
            // Small/original variants live in their own payload row
            var payload =
                    switch (request.getSize()) {
                        case SMALL -> assetData.small(asset.getId());
                        case ORIGINAL -> assetData.original(asset.getId());
                        case MEDIUM ->
                                java.util.Optional.<MediaAssetDataRepository.VariantPayload>empty();
                    };

            if (payload.isPresent()) {
                var variant = payload.get();
                return image(
                        asset.getId(),
                        variant.getContentType(),
                        readBytes(variant.getFileKey(), variant.getBase64()));
            }

            if (request.getSize() == ImageSize.ORIGINAL) {
                throw ApiException.notFound("Original image not found");
            }

            // Main image: file first, then database bytes
            byte[] bytes =
                    asset.getFileKey() != null
                            ? files.read(asset.getFileKey())
                            : readBytes(
                                    null,
                                    assetData
                                            .mainBytes(asset.getId())
                                            .orElseThrow(
                                                    () ->
                                                            ApiException.notFound(
                                                                    "Image not found")));

            return image(asset.getId(), asset.getContentType(), bytes);
        } catch (NoSuchFileException error) {
            throw ApiException.notFound("Image not found");
        } catch (IOException error) {
            throw MediaFiles.storageError(error);
        }
    }

    @Override
    @Transactional(readOnly = true)
    public PaginationResponse<AssetResponse> getAll(String project, AssetFilterRequest filter) {
        // Newest first (default sort in PaginationUtils)
        var page =
                assets.findAll(
                        StorageSpecification.filter(project, filter),
                        PaginationUtils.createPageable(filter));

        return pagination.toPaginationResponse(page.map(mapper::toResponse));
    }

    @Override
    @Transactional(readOnly = true)
    public AssetResponse getById(String project, UUID id) {
        return assets.findByIdAndProjectAndIsDeletedFalse(id, project)
                .map(mapper::toResponse)
                .orElseThrow(() -> ApiException.notFound("Image not found"));
    }

    @Override
    @Transactional
    public AssetResponse delete(String project, UUID id) {
        var asset =
                assets.findByIdAndProjectAndIsDeletedFalse(id, project)
                        .orElseThrow(() -> ApiException.notFound("Image not found"));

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

    private StoredImageResponse image(UUID id, String type, byte[] bytes) {
        return new StoredImageResponse(type, bytes.length, id, new ByteArrayResource(bytes));
    }

    private byte[] readBytes(String key, String encoded) throws IOException {
        return key != null ? files.read(key) : Base64.getDecoder().decode(encoded);
    }

}
