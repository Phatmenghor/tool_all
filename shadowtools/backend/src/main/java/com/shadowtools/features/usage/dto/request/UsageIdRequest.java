package com.shadowtools.features.usage.dto.request;

import jakarta.validation.constraints.NotNull;
import lombok.Data;

import java.util.UUID;

/** Names one usage record in the request body (no path or query parameters). */
@Data
public class UsageIdRequest {

    @NotNull(message = "Id is required")
    private UUID id;
}
