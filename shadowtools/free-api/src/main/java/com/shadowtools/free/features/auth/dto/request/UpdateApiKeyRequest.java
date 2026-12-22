package com.shadowtools.free.features.auth.dto.request;

import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.Size;
import java.time.Instant;
import lombok.Data;

/** Body of PUT and PATCH /api-keys/{id}; every field is optional. */
@Data
public class UpdateApiKeyRequest {

    @Size(max = 100, message = "name must be at most 100 characters")
    private String name;

    @Size(max = 500, message = "description must be at most 500 characters")
    private String description;

    @Min(value = 1, message = "retentionDays must be at least 1")
    private Integer retentionDays;

    private Instant expiresAt;

    /** Must be true to move the expiry earlier than it is now. */
    private boolean confirmShorten;
}
