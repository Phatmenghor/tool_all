package com.resourcestorage.features.storage.mapper;

import com.resourcestorage.features.storage.dto.response.AssetResponse;
import com.resourcestorage.features.storage.dto.response.UploadResponse;
import com.resourcestorage.features.storage.models.FileAsset;
import com.resourcestorage.shared.enums.ImageSize;

import org.mapstruct.Mapper;
import org.mapstruct.Mapping;
import org.mapstruct.ReportingPolicy;

import java.util.LinkedHashMap;
import java.util.Map;

@Mapper(componentModel = "spring", unmappedTargetPolicy = ReportingPolicy.ERROR)
public interface StorageMapper {

    @Mapping(target = "modified", source = "createdAt")
    @Mapping(target = "bytes", expression = "java(asset.mainBytes())")
    AssetResponse toResponse(FileAsset asset);

    /** One size gets {@code url}; multi size gets {@code urls} (sm, md, o). */
    @Mapping(target = "url", expression = "java(multiSize ? null : asset.getPath())")
    @Mapping(target = "urls", expression = "java(multiSize ? urls(asset) : null)")
    UploadResponse toUpload(FileAsset asset, boolean multiSize);

    default Map<String, String> urls(FileAsset asset) {
        var urls = new LinkedHashMap<String, String>();

        for (ImageSize size : ImageSize.values()) {
            urls.put(size.code(), asset.getPath() + "?size=" + size.code());
        }

        return urls;
    }
}
