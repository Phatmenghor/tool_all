package com.resourcestorage.features.storage.dto.response;

import lombok.Value;

import java.util.UUID;

@Value
public class UploadResponse {
    UUID id;
    String path;
    String project;
    String smallUrl;
    String mediumUrl;
    Long smallBytes;
    Long mediumBytes;
    Long originalBytes;
    String largeUrl;
    String originalUrl;
}
