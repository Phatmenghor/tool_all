package com.movie.features.masterdata.service;

import com.movie.features.masterdata.dto.request.MediaMultiUploadRequest;
import com.movie.features.masterdata.dto.request.MediaUploadRequest;
import com.movie.features.masterdata.dto.response.AssetResponse;
import com.movie.features.masterdata.dto.response.UploadResponse;
import com.movie.shared.dto.ApiResponse;

import java.util.UUID;

/** Image upload and delete through Resource Storage. */
public interface MediaUploads {
    ApiResponse<UploadResponse> upload(MediaUploadRequest request);

    ApiResponse<UploadResponse> uploadMulti(MediaMultiUploadRequest request);

    ApiResponse<AssetResponse> delete(UUID id);
}
