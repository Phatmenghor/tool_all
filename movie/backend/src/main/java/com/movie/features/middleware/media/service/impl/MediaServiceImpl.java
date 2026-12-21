package com.movie.features.middleware.media.service.impl;

import com.movie.exception.ApiException;
import com.movie.features.middleware.media.component.MediaAssetPath;
import com.movie.features.middleware.media.component.MediaStorageClient;
import com.movie.features.middleware.media.dto.request.MediaMultiUploadRequest;
import com.movie.features.middleware.media.dto.request.MediaUploadRequest;
import com.movie.features.middleware.media.dto.response.AssetResponse;
import com.movie.features.middleware.media.dto.response.UploadResponse;
import com.movie.features.middleware.media.repository.MediaCleanupRepository;
import com.movie.features.middleware.media.service.MediaReferences;
import com.movie.features.middleware.media.service.MediaUploads;
import com.movie.shared.dto.ApiResponse;

import lombok.RequiredArgsConstructor;

import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.net.URI;
import java.util.ArrayList;
import java.util.LinkedHashSet;
import java.util.Map;
import java.util.Objects;
import java.util.UUID;

/** Manages uploaded images, stored references and cleanup through Resource Storage. */
@Service
@RequiredArgsConstructor
public class MediaServiceImpl implements MediaUploads, MediaReferences {
    private final MediaStorageClient storage;
    private final MediaCleanupRepository cleanup;

    @Override
    public ApiResponse<UploadResponse> upload(MediaUploadRequest request, long uploaderId) {
        return register(storage.upload(request.getFile(), request.getVariants()), uploaderId);
    }

    @Override
    public ApiResponse<UploadResponse> uploadMulti(
            MediaMultiUploadRequest request, long uploaderId) {
        return register(storage.uploadMulti(request.getFile()), uploaderId);
    }

    @Override
    @Transactional
    public ApiResponse<AssetResponse> delete(UUID id) {
        cleanup.lock(id);
        if (cleanup.referenced(id)) {
            throw ApiException.conflict("The image is still in use");
        }
        if (!cleanup.managed(id) || cleanup.deleted(id)) {
            throw ApiException.notFound("Record not found");
        }
        var response = storage.delete(id);
        cleanup.complete(id, true);
        return response;
    }

    @Override
    public String asset(String path) {
        if (path == null || path.isBlank()) return null;
        var reference = MediaAssetPath.reference(path);
        cleanup.lock(reference.getId());
        if (cleanup.deleted(reference.getId()))
            throw ApiException.badRequest("Image path is not valid");
        return reference.getPath();
    }

    @Override
    public String profileAsset(String path, long userId, String existing) {
        var reference = MediaAssetPath.reference(path);
        cleanup.lock(reference.getId());
        if (!reference.getPath().equals(existing) && !cleanup.ownedBy(reference.getId(), userId)) {
            throw ApiException.forbidden("Access denied");
        }
        if (cleanup.deleted(reference.getId()))
            throw ApiException.badRequest("Image path is not valid");
        return reference.getPath();
    }

    @Override
    public void deleteReplacedPath(String previous, String current) {
        if (Objects.equals(previous, current)) return;
        MediaAssetPath.savedAssetId(previous).ifPresent(cleanup::enqueue);
    }

    @Override
    public void deleteReplaced(
            Map<String, Object> previous, Map<String, Object> current, String... fields) {
        for (String field : fields) {
            if (previous.get(field) instanceof String old) {
                deleteReplacedPath(old, (String) current.get(field));
            }
        }
    }

    private ApiResponse<UploadResponse> register(
            ApiResponse<UploadResponse> response, long uploaderId) {
        var data = response.getData();
        var urls = new ArrayList<String>();
        if (data.getUrl() != null) urls.add(data.getUrl());
        if (data.getUrls() != null) urls.addAll(data.getUrls().values());

        // Parse every returned URL before registering any assets.
        var ids = new LinkedHashSet<UUID>();
        try {
            for (String url : urls) ids.add(MediaAssetPath.assetId(URI.create(url).getPath()));
        } catch (IllegalArgumentException | NullPointerException invalid) {
            throw ApiException.unavailable(invalid);
        }
        ids.forEach(id -> cleanup.register(id, uploaderId));
        return response;
    }
}
