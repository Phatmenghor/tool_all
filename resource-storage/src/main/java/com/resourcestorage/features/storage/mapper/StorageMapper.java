package com.resourcestorage.features.storage.mapper;

import com.resourcestorage.features.storage.dto.response.AssetResponse;
import com.resourcestorage.features.storage.dto.response.UploadResponse;
import com.resourcestorage.features.storage.models.FileAsset;

import org.mapstruct.Mapper;
import org.mapstruct.Mapping;
import org.mapstruct.ReportingPolicy;

@Mapper(componentModel = "spring", unmappedTargetPolicy = ReportingPolicy.ERROR)
public interface StorageMapper {

    @Mapping(target = "modified", source = "createdAt")
    AssetResponse toResponse(FileAsset asset);

    @Mapping(target = "relativePath", source = "path")
    UploadResponse toUpload(FileAsset asset);
}
