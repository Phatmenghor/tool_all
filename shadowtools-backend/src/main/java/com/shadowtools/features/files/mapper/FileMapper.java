package com.shadowtools.features.files.mapper;

import com.shadowtools.features.files.dto.FileDtos.FileResponse;
import com.shadowtools.features.files.models.StoredFile;
import org.mapstruct.Mapper;
import org.mapstruct.Mapping;
import org.mapstruct.ReportingPolicy;

/** Stored image to its public URLs (one read endpoint serves every size). */
@Mapper(componentModel = "spring", unmappedTargetPolicy = ReportingPolicy.ERROR)
public interface FileMapper {
    String READ_PATH = "/api/v1/public/files/";

    @Mapping(target = "url", expression = "java(READ_PATH + file.getId())")
    @Mapping(target = "thumbUrl", expression = "java(READ_PATH + file.getId() + \"?size=thumb\")")
    @Mapping(target = "mediumUrl", expression = "java(READ_PATH + file.getId() + \"?size=medium\")")
    @Mapping(target = "largeUrl", expression = "java(READ_PATH + file.getId() + \"?size=large\")")
    FileResponse toResponse(StoredFile file);
}
