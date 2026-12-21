package com.resourcestorage.features.storage.service;

import com.resourcestorage.features.storage.dto.request.ImageReadRequest;
import com.resourcestorage.features.storage.dto.request.UploadImageRequest;
import com.resourcestorage.features.storage.dto.request.UploadMultiRequest;
import com.resourcestorage.features.storage.dto.response.AssetResponse;
import com.resourcestorage.features.storage.dto.response.DeletedAssetsResponse;
import com.resourcestorage.features.storage.dto.response.StoredImageResponse;
import com.resourcestorage.features.storage.dto.response.UploadResponse;

import java.util.UUID;

public interface StorageService {
    UploadResponse upload(String project, UploadImageRequest request);

    UploadResponse uploadMulti(String project, UploadMultiRequest request);

    StoredImageResponse read(ImageReadRequest request);

    AssetResponse delete(String project, UUID id);

    DeletedAssetsResponse deleteAll(String project);
}
