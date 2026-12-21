package com.resourcestorage.features.storage.service;

import com.resourcestorage.features.storage.dto.filter.AssetFilterRequest;
import com.resourcestorage.features.storage.dto.request.ImageReadRequest;
import com.resourcestorage.features.storage.dto.request.UploadImageRequest;
import com.resourcestorage.features.storage.dto.request.UploadImagesRequest;
import com.resourcestorage.features.storage.dto.response.AssetResponse;
import com.resourcestorage.features.storage.dto.response.DeletedAssetsResponse;
import com.resourcestorage.features.storage.dto.response.StoredImageResponse;
import com.resourcestorage.features.storage.dto.response.UploadResponse;
import com.resourcestorage.shared.dto.PaginationResponse;

import java.util.List;
import java.util.UUID;

public interface MediaService {
    UploadResponse upload(String project, UploadImageRequest request);

    List<UploadResponse> uploadAll(String project, UploadImagesRequest request);

    StoredImageResponse read(ImageReadRequest request);

    AssetResponse delete(String project, UUID id);

    DeletedAssetsResponse deleteProject(String project);

    PaginationResponse<AssetResponse> mediaAssets(String project, AssetFilterRequest filter);

    AssetResponse getById(String project, UUID id);
}
