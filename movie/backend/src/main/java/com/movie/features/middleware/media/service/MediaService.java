package com.movie.features.middleware.media.service;

import com.movie.features.middleware.media.dto.request.MediaMultiUploadRequest;
import com.movie.features.middleware.media.dto.request.MediaUploadRequest;
import com.movie.features.middleware.media.dto.response.AssetResponse;
import com.movie.features.middleware.media.dto.response.UploadResponse;
import com.movie.shared.dto.ApiResponse;

import java.util.UUID;

/** Movie's entry point for Resource Storage uploads, deletion and image references. */
public interface MediaService {
    ApiResponse<UploadResponse> upload(MediaUploadRequest request, long uploaderId);

    ApiResponse<UploadResponse> uploadMulti(MediaMultiUploadRequest request, long uploaderId);

    ApiResponse<AssetResponse> delete(UUID id);

    /** Validates a new image reference and returns its relative path. Blank values clear it. */
    String asset(String path);

    /** Validates ownership when a user attaches an image to their profile. */
    String profileAsset(String path, long userId, String existing);

    /** Queues an image for cleanup when its reference changes. */
    void deleteReplacedPath(String previous, String current);
}
