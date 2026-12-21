package com.resourcestorage.features.storage.dto.response;

import com.fasterxml.jackson.annotation.JsonInclude;

import lombok.Value;

import java.util.Map;
import java.util.UUID;

/**
 * Single-size upload: {@code url}. Multi-size upload: {@code urls} with the links sm, md and o.
 */
@Value
@JsonInclude(JsonInclude.Include.NON_NULL)
public class UploadResponse {
    UUID id;
    String path;
    String url;
    Map<String, String> urls;
}
