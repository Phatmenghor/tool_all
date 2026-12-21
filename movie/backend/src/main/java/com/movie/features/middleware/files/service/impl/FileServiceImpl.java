package com.movie.features.middleware.files.service.impl;

import com.movie.config.FileStorageProperties;
import com.movie.exception.ApiException;
import com.movie.features.middleware.files.component.FileAssetPath;
import com.movie.features.middleware.files.component.FileStorageClient;
import com.movie.features.middleware.files.dto.request.FileMultiUploadRequest;
import com.movie.features.middleware.files.dto.request.FileUploadRequest;
import com.movie.features.middleware.files.dto.response.AssetResponse;
import com.movie.features.middleware.files.dto.response.UploadResponse;
import com.movie.features.middleware.files.repository.FileAssetRepository;
import com.movie.features.middleware.files.service.FileService;
import com.movie.shared.dto.ApiResponse;

import lombok.RequiredArgsConstructor;

import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Instant;
import java.util.Objects;
import java.util.UUID;

/** Forwards uploads to Resource Storage and protects images referenced by Movie. */
@Service
@RequiredArgsConstructor
public class FileServiceImpl implements FileService {
    private final FileStorageClient storage;
    private final FileAssetRepository assets;
    private final FileStorageProperties properties;

    @Override
    public ApiResponse<UploadResponse> upload(FileUploadRequest request) {
        return storage.upload(request.getFile(), request.getVariants());
    }

    @Override
    public ApiResponse<UploadResponse> uploadMulti(FileMultiUploadRequest request) {
        return storage.uploadMulti(request.getFile());
    }

    @Override
    @Transactional(noRollbackFor = ApiException.class)
    public ApiResponse<AssetResponse> delete(UUID id) {
        var asset = assets.lockReference(id);
        if (assets.hasReference(id)) throw ApiException.conflict("The image is still in use");
        if (asset.isDeleted()) throw ApiException.notFound("Record not found");

        try {
            var response = storage.delete(id);
            asset.markDeleted(Instant.now());
            return response;
        } catch (ApiException error) {
            // Storage may have accepted an earlier delete before Movie could persist it.
            if (error.getStatusCode().value() == HttpStatus.NOT_FOUND.value()) {
                asset.markDeleted(Instant.now());
            }
            throw error;
        }
    }

    @Override
    @Transactional
    public String asset(String path) {
        if (path == null || path.isBlank()) return null;
        var reference = FileAssetPath.reference(path, properties.getProject());
        var asset = assets.lockReference(reference.getId());
        if (asset.isDeleted()) throw ApiException.badRequest("Image path is not valid");
        return reference.getPath();
    }

    @Override
    @Transactional
    public void deleteReplacedPath(String previous, String current) {
        if (Objects.equals(previous, current)) return;
        FileAssetPath.savedAssetId(previous, properties.getProject())
                .ifPresent(assets::queueCleanup);
    }
}
