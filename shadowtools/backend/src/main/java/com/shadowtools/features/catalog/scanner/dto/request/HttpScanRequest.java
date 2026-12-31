package com.shadowtools.features.catalog.scanner.dto.request;

import com.fasterxml.jackson.annotation.JsonProperty;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;
import lombok.Data;

import java.util.Map;

/** Public HTTP scan. Fields are write-only so the target never appears in logged arguments. */
@Data
public class HttpScanRequest {

    @JsonProperty(access = JsonProperty.Access.WRITE_ONLY)
    @NotBlank(message = "URL is required")
    @Size(max = 2048, message = "URL is too long")
    private String url;

    @JsonProperty(access = JsonProperty.Access.WRITE_ONLY)
    @Pattern(regexp = "GET|HEAD", flags = Pattern.Flag.CASE_INSENSITIVE, message = "Method must be GET or HEAD")
    private String method = "GET";

    @JsonProperty(access = JsonProperty.Access.WRITE_ONLY)
    private Boolean followRedirects = true;

    @JsonProperty(access = JsonProperty.Access.WRITE_ONLY)
    @Min(value = 0, message = "Max redirects cannot be negative")
    @Max(value = 5, message = "Max redirects cannot exceed 5")
    private Integer maxRedirects = 5;

    @JsonProperty(access = JsonProperty.Access.WRITE_ONLY)
    @AllowedScanHeaders
    private Map<String, String> headers;

    @JsonProperty(access = JsonProperty.Access.WRITE_ONLY)
    private Boolean includeBody = false;

    @JsonProperty(access = JsonProperty.Access.WRITE_ONLY)
    @Min(value = 1, message = "Body limit must be at least 1")
    @Max(value = 4096, message = "Body limit cannot exceed 4096")
    private Integer bodyLimit = 1024;
}
