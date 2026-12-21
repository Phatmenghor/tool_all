package com.resourcestorage.features.storage.dto.response;

import com.fasterxml.jackson.annotation.JsonInclude;

import lombok.Value;

import java.util.Map;

/**
 * Upload result. One size: {@code url}. Multi size: {@code urls} with the links sm, md and o. Links
 * are relative, for example {@code /media/movie/2026-12/<id>}; save them as they are.
 */
@Value
@JsonInclude(JsonInclude.Include.NON_NULL)
public class UploadResponse {
    String url;
    Map<String, String> urls;
}
