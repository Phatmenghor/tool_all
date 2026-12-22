package com.shadowtools.free.features.auth.dto.request;

import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;
import java.time.Instant;
import lombok.Data;

/** Body of POST /api-keys. */
@Data
public class CreateApiKeyRequest {

    @NotBlank(message = "name is required")
    @Size(max = 100, message = "name must be at most 100 characters")
    private String name;

    @Size(max = 500, message = "description must be at most 500 characters")
    private String description;

    /** How long the sandbox is kept; 7 days when omitted. */
    @Min(value = 1, message = "retentionDays must be at least 1")
    private Integer retentionDays;

    /** An exact expiry, used instead of retentionDays. */
    private Instant expiresAt;

    @Pattern(regexp = "ACTIVE|DISABLED", message = "status must be ACTIVE or DISABLED")
    private String status;
}
