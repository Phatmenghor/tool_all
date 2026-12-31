package com.shadowtools.features.catalog.scanner.dto.request;

import com.fasterxml.jackson.annotation.JsonProperty;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;
import lombok.Data;

@Data
public class TlsScanRequest {

    @JsonProperty(access = JsonProperty.Access.WRITE_ONLY)
    @NotBlank(message = "Host is required")
    @Size(max = 255, message = "Host is too long")
    private String host;

    @JsonProperty(access = JsonProperty.Access.WRITE_ONLY)
    @Min(value = 1, message = "Port must be between 1 and 65535")
    @Max(value = 65535, message = "Port must be between 1 and 65535")
    private Integer port = 443;

    @JsonProperty(access = JsonProperty.Access.WRITE_ONLY)
    private Boolean checkProtocols = true;

    @JsonProperty(access = JsonProperty.Access.WRITE_ONLY)
    private Boolean checkCiphers = true;

    @JsonProperty(access = JsonProperty.Access.WRITE_ONLY)
    private Boolean checkHsts = true;
}
