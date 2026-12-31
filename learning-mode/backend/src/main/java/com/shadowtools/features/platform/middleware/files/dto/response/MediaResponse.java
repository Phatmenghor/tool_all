package com.shadowtools.features.platform.middleware.files.dto.response;

import com.fasterxml.jackson.annotation.JsonInclude;
import lombok.Value;

import java.util.Map;

/**
 * Upload result. One size: {@code url}. Three sizes: {@code urls} with the links sm, md and o.
 * Links are relative ({@code /media/<project>/<yyyy-MM>/<id>}) and are saved as they are.
 */
@Value
@JsonInclude(JsonInclude.Include.NON_NULL)
public class MediaResponse {
    String url;
    Map<String, String> urls;
}
