package com.movie.features.masterdata.service.impl;

import com.movie.features.masterdata.component.MediaStorageClient;
import com.movie.features.masterdata.dto.request.MediaMultiUploadRequest;
import com.movie.features.masterdata.dto.request.MediaUploadRequest;
import com.movie.features.masterdata.dto.response.AssetResponse;
import com.movie.features.masterdata.dto.response.UploadResponse;
import com.movie.features.masterdata.service.MediaUploads;
import com.movie.shared.dto.ApiResponse;

import lombok.RequiredArgsConstructor;

import org.springframework.stereotype.Service;

import java.util.UUID;

@Service
@RequiredArgsConstructor
public class MediaUploadsImpl implements MediaUploads {
    private final MediaStorageClient storage;

    @Override
    public ApiResponse<UploadResponse> upload(MediaUploadRequest request) {
        return storage.upload(request.getFile(), request.getVariants());
    }

    @Override
    public ApiResponse<UploadResponse> uploadMulti(MediaMultiUploadRequest request) {
        return storage.uploadMulti(request.getFile());
    }

    @Override
    public ApiResponse<AssetResponse> delete(UUID id) {
        return storage.delete(id);
    }
}
