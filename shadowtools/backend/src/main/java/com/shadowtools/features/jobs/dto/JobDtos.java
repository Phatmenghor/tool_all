package com.shadowtools.features.jobs.dto;

import java.util.List;
import org.springframework.web.multipart.MultipartFile;
import jakarta.validation.constraints.Size;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.NotBlank;
import com.shadowtools.enums.JobStatus;
import com.shadowtools.shared.dto.BaseFilterRequest;
import lombok.Data;
import lombok.EqualsAndHashCode;

import java.time.LocalDateTime;
import java.util.UUID;

/** Request and response types for processing jobs and result downloads. */
public final class JobDtos {
    private JobDtos() {}

    // ── Requests ──

    /**
     * Multipart body of POST /public/jobs (and the admin preview): the tool, its JSON options and
     * the input files.
     */
    @Data
    public static class JobSubmitRequest {
        @NotBlank(message = "tool is required")
        @Pattern(regexp = "^[a-z0-9-]+$")
        @Size(max = 100)
        private String tool;

        @Size(max = 2_100_000)
        private String options;

        private List<MultipartFile> files;

        @Size(max = 60)
        private String extraName;

        private MultipartFile extra;

        /** Normalizes an absent multipart file collection to an empty list. */
        public List<MultipartFile> filesOrEmpty() {
            return files == null ? List.of() : files;
        }
    }

    // ── Filters (list / search / query) ──

    /** Filters and pagination for processing history. */
    @Data
    @EqualsAndHashCode(callSuper = true)
    public static class JobFilterRequest extends BaseFilterRequest {
        private JobStatus status;

        @Size(max = 100)
        @Pattern(regexp = "^[a-z0-9-]*$", message = "Invalid slug")
        private String toolSlug;
    }

    /**
     * {@code ?token=} that unlocks one job's status and download (download links are opened
     * directly, so it stays in the URL).
     */
    @Data
    public static class JobTokenQuery {
        @NotBlank(message = "token is required")
        @Size(max = 128)
        private String token;
    }

    // ── Responses ──

    /** Returned to the creator. {@code downloadUrl} contains the one-time-visible token. */
    public record JobResponse(
            UUID id,
            String tool,
            JobStatus status,
            String filename,
            String contentType,
            Long sizeBytes,
            String metaJson,
            String downloadUrl,
            LocalDateTime expiresAt,
            String errorCode,
            String errorMessage,
            Long durationMs,
            LocalDateTime createdAt) {}
}
