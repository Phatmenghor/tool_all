package com.shadowtools.free.features.media.mapper;

import com.shadowtools.free.features.media.component.ResourceStorageClient;
import com.shadowtools.free.features.media.dto.response.FileResponse;
import com.shadowtools.free.features.media.models.Upload;
import org.mapstruct.Mapper;
import org.mapstruct.Mapping;
import org.mapstruct.ReportingPolicy;
import org.springframework.beans.factory.annotation.Autowired;

/** Maps an upload to what the owner sees. */
@Mapper(unmappedTargetPolicy = ReportingPolicy.IGNORE)
public abstract class FileMapper {

    @Autowired
    protected ResourceStorageClient storage;

    @Mapping(target = "size", source = "sizeBytes")
    @Mapping(target = "type", source = "contentType")
    @Mapping(target = "url", expression = "java(publicUrl(upload))")
    public abstract FileResponse toResponse(Upload upload);

    /** The public address of a stored file, or null for old rows that keep their bytes in the database. */
    protected String publicUrl(Upload upload) {
        return upload.getMediaUrl() == null ? null : storage.publicUrl(upload.getMediaUrl(), "o");
    }
}
