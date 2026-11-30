package com.shadowtools.features.jobs.dto;

import com.shadowtools.enums.job.JobStatus;
import com.shadowtools.shared.dto.BaseFilterRequest;
import lombok.Data;
import lombok.EqualsAndHashCode;

import java.time.LocalDateTime;
import java.util.UUID;

public final class JobDtos {
    private JobDtos() {}

    /** Returned to the creator. {@code downloadUrl} contains the one-time-visible token. */
    public record JobResponse(UUID id, String tool, JobStatus status, String filename, String contentType, Long sizeBytes, String metaJson,
                              String downloadUrl, LocalDateTime expiresAt, String errorCode, String errorMessage, Long durationMs, LocalDateTime createdAt) {}

    @Data @EqualsAndHashCode(callSuper = true)
    public static class JobFilterRequest extends BaseFilterRequest {
        private JobStatus status;
        private String toolSlug;
    }
}
