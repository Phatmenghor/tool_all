package com.shadowtools.features.jobs.models;

import com.shadowtools.enums.JobStatus;
import com.shadowtools.shared.domain.BaseUUIDEntity;
import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.Index;
import jakarta.persistence.Table;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

import java.time.LocalDateTime;
import java.util.UUID;

/** Persistent job state, input metrics and result metadata. */
@Entity
@Table(
        name = "processing_jobs",
        indexes = {
            @Index(name = "idx_jobs_status_expiry", columnList = "status, expires_at"),
            @Index(name = "idx_jobs_user", columnList = "user_id, created_at"),
            @Index(name = "idx_jobs_tool", columnList = "tool_slug, created_at")
        })
@Getter
@Setter
@NoArgsConstructor
public class ProcessingJob extends BaseUUIDEntity {
    @Column(name = "tool_slug", nullable = false, length = 100)
    private String toolSlug;

    @Column(name = "user_id")
    private UUID userId;

    @Column(name = "subject_key", nullable = false, length = 80)
    private String subjectKey;

    @Enumerated(EnumType.STRING)
    @Column(name = "status", nullable = false, length = 20)
    private JobStatus status = JobStatus.QUEUED;

    @Column(name = "input_files", nullable = false)
    private Integer inputFiles = 0;

    @Column(name = "input_bytes", nullable = false)
    private Long inputBytes = 0L;

    @Column(name = "output_bytes")
    private Long outputBytes;

    @Column(name = "result_filename", length = 200)
    private String resultFilename;

    @Column(name = "result_mime", length = 100)
    private String resultMime;

    /** Random file name inside the private storage dir. Never derived from user input. */
    @Column(name = "storage_name", length = 80)
    private String storageName;

    /** SHA-256 of the download token; the token itself is only ever shown to the creator. */
    @Column(name = "token_hash", length = 64)
    private String tokenHash;

    @Column(name = "error_code", length = 60)
    private String errorCode;

    @Column(name = "error_message", length = 500)
    private String errorMessage;

    @Column(name = "meta_json", length = 20000)
    private String metaJson;

    @Column(name = "duration_ms")
    private Long durationMs;

    @Column(name = "completed_at")
    private LocalDateTime completedAt;

    @Column(name = "expires_at")
    private LocalDateTime expiresAt;
}
