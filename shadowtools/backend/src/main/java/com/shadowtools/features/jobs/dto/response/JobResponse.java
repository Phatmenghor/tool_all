package com.shadowtools.features.jobs.dto.response;

import com.shadowtools.enums.JobStatus;
import java.time.LocalDateTime;
import java.util.UUID;
import lombok.Value;

/** Returned to the creator. {@code downloadUrl} contains the one-time-visible token. */
@Value
public class JobResponse {

    UUID id;
    String tool;
    JobStatus status;
    String filename;
    String contentType;
    Long sizeBytes;
    String metaJson;
    String downloadUrl;
    LocalDateTime expiresAt;
    String errorCode;
    String errorMessage;
    Long durationMs;
    LocalDateTime createdAt;
}
