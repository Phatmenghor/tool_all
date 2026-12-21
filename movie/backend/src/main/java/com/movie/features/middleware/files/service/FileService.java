package com.movie.features.middleware.files.service;

import com.movie.features.middleware.files.dto.request.FileMultiUploadRequest;
import com.movie.features.middleware.files.dto.request.FileUploadRequest;
import com.movie.features.middleware.files.dto.response.AssetResponse;
import com.movie.features.middleware.files.dto.response.UploadResponse;
import com.movie.shared.dto.ApiResponse;

import java.util.UUID;

/** Movie's entry point for Resource Storage uploads, deletion and image references. */
public interface FileService {
    ApiResponse<UploadResponse> upload(FileUploadRequest request);

    ApiResponse<UploadResponse> uploadMulti(FileMultiUploadRequest request);

    ApiResponse<AssetResponse> delete(UUID id);

    /** Validates a new image reference and returns its relative path. Blank values clear it. */
    String asset(String path);

    /** Queues an image for cleanup when its reference changes. */
    void deleteReplacedPath(String previous, String current);
}
