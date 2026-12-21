package com.resourcestorage.features.storage.dto.response;

import com.fasterxml.jackson.annotation.JsonInclude;

import lombok.Value;

import java.util.Map;
import java.util.UUID;

/**
 * Upload result. One image: {@code url}. Several sizes: {@code urls} with the links sm, md and o.
 */
@Value
@JsonInclude(JsonInclude.Include.NON_NULL)
public class UploadResponse {
    UUID id;
    String key;
    String baseUrl;
    String relativePath;
    String url;
    Map<String, String> urls;
}
