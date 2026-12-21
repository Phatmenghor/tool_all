package com.movie.features.middleware.media.service;

import com.movie.features.middleware.media.dto.request.MediaMultiUploadRequest;
import com.movie.features.middleware.media.dto.request.MediaUploadRequest;
import com.movie.features.middleware.media.dto.response.AssetResponse;
import com.movie.features.middleware.media.dto.response.UploadResponse;
import com.movie.shared.dto.ApiResponse;

import java.util.UUID;

/** Image upload and delete through Resource Storage. */
public interface MediaUploads {
    ApiResponse<UploadResponse> upload(MediaUploadRequest request, long uploaderId);

    ApiResponse<UploadResponse> uploadMulti(MediaMultiUploadRequest request, long uploaderId);

    ApiResponse<AssetResponse> delete(UUID id);
}
