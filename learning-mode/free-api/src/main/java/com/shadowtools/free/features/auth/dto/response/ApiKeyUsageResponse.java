package com.shadowtools.free.features.auth.dto.response;

import lombok.Data;

/** Storage and retention figures of one sandbox. */
@Data
public class ApiKeyUsageResponse {
    private String status;
    private String expiresAt;
    private long remainingHours;
    private int records;
    private int maxRecords;
    private int remainingRecords;
    private long uploadBytes;
    private long maxUploadBytes;
    private long totalRequests;
}
