package com.shadowtools.features.catalog.scanner.dto.request;

import com.fasterxml.jackson.annotation.JsonProperty;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;
import lombok.Data;

import java.util.List;

@Data
public class DnsScanRequest {

    @JsonProperty(access = JsonProperty.Access.WRITE_ONLY)
    @NotBlank(message = "Name is required")
    @Size(max = 255, message = "Name is too long")
    private String name;

    @JsonProperty(access = JsonProperty.Access.WRITE_ONLY)
    @Size(max = 9, message = "At most 9 record types")
    private List<@NotNull(message = "Record type is required") @Pattern(regexp = "A|AAAA|CNAME|MX|TXT|NS|SOA|CAA|PTR", flags = Pattern.Flag.CASE_INSENSITIVE, message = "Unsupported record type") String> types;
}
