package com.shadowtools.features.catalog.scanner.dto.request;

import com.fasterxml.jackson.annotation.JsonProperty;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;
import lombok.Data;

/** Public RDAP lookup. The domain is write-only so it never appears in logged arguments. */
@Data
public class RdapScanRequest {

    @JsonProperty(access = JsonProperty.Access.WRITE_ONLY)
    @NotBlank(message = "Domain is required")
    @Size(max = 300, message = "Domain is too long")
    private String domain;
}
