package com.movie.features.middleware.media.dto.response;

import com.fasterxml.jackson.annotation.JsonInclude;

import lombok.Value;

import java.util.Map;

/**
 * Upload result from Resource Storage. One size: {@code url}. Multi size: {@code urls} with the
 * links sm, md and o. Links are relative and are saved as they are.
 */
@Value
@JsonInclude(JsonInclude.Include.NON_NULL)
public class UploadResponse {
    String url;
    Map<String, String> urls;
}
