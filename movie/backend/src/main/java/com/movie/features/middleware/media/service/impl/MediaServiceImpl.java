package com.movie.features.middleware.media.service.impl;

import com.movie.exception.ApiException;
import com.movie.features.middleware.media.component.MediaAssetPath;
import com.movie.features.middleware.media.component.MediaStorageClient;
import com.movie.features.middleware.media.component.MediaUploadRegistry;
import com.movie.features.middleware.media.dto.request.MediaMultiUploadRequest;
import com.movie.features.middleware.media.dto.request.MediaUploadRequest;
import com.movie.features.middleware.media.dto.response.AssetResponse;
import com.movie.features.middleware.media.dto.response.UploadResponse;
import com.movie.features.middleware.media.repository.MediaAssetRepository;
import com.movie.features.middleware.media.service.MediaService;
import com.movie.shared.dto.ApiResponse;

import lombok.RequiredArgsConstructor;

import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Instant;
import java.util.Objects;
import java.util.UUID;

/** Manages uploaded images and their references in the Movie database. */
@Service
@RequiredArgsConstructor
public class MediaServiceImpl implements MediaService {
    private final MediaStorageClient storage;
    private final MediaAssetRepository assets;
    private final MediaUploadRegistry uploads;

    @Override
    public ApiResponse<UploadResponse> upload(MediaUploadRequest request, long uploaderId) {
        var file = request.getFile();
        var response = storage.upload(file, request.getVariants());
        uploads.record(response.getData(), file, uploaderId);
        return response;
    }

    @Override
    public ApiResponse<UploadResponse> uploadMulti(
            MediaMultiUploadRequest request, long uploaderId) {
        var file = request.getFile();
        var response = storage.uploadMulti(file);
        uploads.record(response.getData(), file, uploaderId);
        return response;
    }

    @Override
    @Transactional(noRollbackFor = ApiException.class)
    public ApiResponse<AssetResponse> delete(UUID id) {
        var asset = assets.findForUpdate(id);
        if (assets.hasReference(id)) throw ApiException.conflict("The image is still in use");
        var managed =
                asset.filter(value -> value.isManaged() && !value.isDeleted())
                        .orElseThrow(() -> ApiException.notFound("Record not found"));

        try {
            var response = storage.delete(id);
            managed.markDeleted(Instant.now());
            return response;
        } catch (ApiException error) {
            // Storage may have accepted an earlier delete before Movie could persist it.
            if (error.getStatusCode().value() == HttpStatus.NOT_FOUND.value()) {
                managed.markDeleted(Instant.now());
            }
            throw error;
        }
    }

    @Override
    @Transactional
    public String asset(String path) {
        if (path == null || path.isBlank()) return null;
        var reference = MediaAssetPath.reference(path);
        var asset = assets.lockReference(reference.getId());
        if (asset.isDeleted()) throw ApiException.badRequest("Image path is not valid");
        return reference.getPath();
    }

    @Override
    @Transactional
    public String profileAsset(String path, long userId, String existing) {
        var reference = MediaAssetPath.reference(path);
        var asset = assets.lockReference(reference.getId());
        if (!reference.getPath().equals(existing) && !asset.ownedBy(userId)) {
            throw ApiException.forbidden("Access denied");
        }
        if (asset.isDeleted()) throw ApiException.badRequest("Image path is not valid");
        return reference.getPath();
    }

    @Override
    @Transactional
    public void deleteReplacedPath(String previous, String current) {
        if (Objects.equals(previous, current)) return;
        MediaAssetPath.savedAssetId(previous).ifPresent(assets::queueCleanup);
    }
}
