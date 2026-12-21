package com.resourcestorage.features.storage.mapper;

import com.resourcestorage.features.storage.dto.response.AssetResponse;
import com.resourcestorage.features.storage.dto.response.UploadResponse;
import com.resourcestorage.features.storage.models.FileAsset;
import com.resourcestorage.features.storage.models.FileVariant;
import com.resourcestorage.shared.enums.ImageSize;

import org.mapstruct.Mapper;
import org.mapstruct.Mapping;
import org.mapstruct.ReportingPolicy;

@Mapper(
        componentModel = "spring",
        imports = ImageSize.class,
        unmappedTargetPolicy = ReportingPolicy.ERROR)
public interface StorageMapper {

    @Mapping(target = "modified", source = "createdAt")
    AssetResponse toResponse(FileAsset asset);

    @Mapping(target = "smallUrl", expression = "java(url(asset, ImageSize.SMALL, variants))")
    @Mapping(target = "mediumUrl", expression = "java(url(asset, ImageSize.MEDIUM, variants))")
    @Mapping(
            target = "largeUrl",
            expression = "java(variants ? asset.getPath() + \"?size=large\" : asset.getPath())")
    @Mapping(
            target = "originalUrl",
            expression = "java(variants ? url(asset, ImageSize.ORIGINAL, true) : null)")
    @Mapping(target = "smallBytes", expression = "java(bytes(asset, ImageSize.SMALL))")
    @Mapping(target = "mediumBytes", expression = "java(bytes(asset, ImageSize.MEDIUM))")
    @Mapping(target = "originalBytes", expression = "java(bytes(asset, ImageSize.ORIGINAL))")
    UploadResponse toUpload(FileAsset asset, boolean variants);

    default String url(FileAsset asset, ImageSize size, boolean variants) {
        return variants ? asset.getPath() + "?size=" + size.queryValue() : asset.getPath();
    }

    /** Stored size of one version, or null when that version was not saved. */
    default Long bytes(FileAsset asset, ImageSize size) {
        return asset.variant(size).map(FileVariant::getBytes).orElse(null);
    }
}
