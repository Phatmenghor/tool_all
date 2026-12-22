package com.shadowtools.free.features.auth.dto.request;

import jakarta.validation.constraints.Min;
import java.time.Instant;
import lombok.Data;

/** Body of POST /api-keys/{id}/extend and POST /sandbox/extend. */
@Data
public class ExtendApiKeyRequest {

    /** Days added to the current expiry; 7 when omitted. */
    @Min(value = 1, message = "extendDays must be at least 1")
    private Integer extendDays;

    /** An exact new expiry, used instead of extendDays. */
    private Instant expiresAt;
}
