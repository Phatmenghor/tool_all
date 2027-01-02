package com.shadowtools.free.features.management.dto.response;

import com.fasterxml.jackson.annotation.JsonProperty;
import lombok.Data;

/** The platform limits and switches, with the field names the service bridge expects. */
@Data
public class PolicyResponse {
    private boolean maintenance;
    private boolean ecommerce;
    private boolean movie;

    @JsonProperty("requests_per_second")
    private int requestsPerSecond;
}
