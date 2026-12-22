package com.shadowtools.free.features.auth.dto.response;

import com.fasterxml.jackson.annotation.JsonInclude;
import lombok.Data;

/** An API key as shown to its owner. The secret is only present right after create or regenerate. */
@Data
public class ApiKeyResponse {
    private long id;
    private String name;
    private String description;
    private String status;
    private String maskedKey;
    private long totalRequests;
    private String createdAt;
    private String lastUsed;
    private String expiresAt;
    private long remainingHours;

    /** IN_3_DAYS, IN_1_DAY or IN_1_HOUR when the key is about to expire; null otherwise. */
    @JsonInclude(JsonInclude.Include.NON_NULL)
    private String expiryWarning;
    private int records;

    @JsonInclude(JsonInclude.Include.NON_NULL)
    private String secret;
}
