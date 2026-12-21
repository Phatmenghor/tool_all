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
    AssetResponse toResponse(FileAsset asset);

    /** One size gets {@code url}; several sizes get {@code urls} (sm, md, o). */
    @Mapping(target = "key", expression = "java(key(asset))")
    @Mapping(target = "relativePath", source = "asset.path")
    @Mapping(target = "url", expression = "java(multiSize ? null : baseUrl + asset.getPath())")
    @Mapping(target = "urls", expression = "java(multiSize ? urls(asset, baseUrl) : null)")
    UploadResponse toUpload(FileAsset asset, boolean multiSize, String baseUrl);

    /** Storage key: the public path without the /media/ prefix. */
    default String key(FileAsset asset) {
        return asset.getPath().substring("/media/".length());
    }

    default Map<String, String> urls(FileAsset asset, String baseUrl) {
        var urls = new LinkedHashMap<String, String>();

        for (ImageSize size : ImageSize.values()) {
            urls.put(size.code(), baseUrl + asset.getPath() + "?size=" + size.code());
        }

        return urls;
    }
}
