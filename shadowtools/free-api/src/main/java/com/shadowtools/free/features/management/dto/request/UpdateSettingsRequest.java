package com.shadowtools.free.features.management.dto.request;

import com.fasterxml.jackson.annotation.JsonProperty;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotNull;
import lombok.Data;

/** Body of PUT /internal/settings: every editable setting, none left out. */
@Data
public class UpdateSettingsRequest {

    @NotNull(message = "maintenance is required")
    private Boolean maintenance;

    @NotNull(message = "ecommerce is required")
    private Boolean ecommerce;

    @NotNull(message = "movie is required")
    private Boolean movie;

    @NotNull(message = "requests_per_second is required")
    @Min(value = 1, message = "requests_per_second must be at least 1")
    @Max(value = 1_000_000, message = "requests_per_second must be at most 1000000")
    @JsonProperty("requests_per_second")
    private Integer requestsPerSecond;
}
