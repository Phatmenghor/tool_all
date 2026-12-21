package com.shadowtools.features.jobs.service;

import com.shadowtools.features.jobs.models.ProcessingJob;
import java.time.LocalDateTime;
import java.util.UUID;

/**
 * Short transactions for job state changes: each loads the row fresh, so no detached entity is ever
 * merged back.
 */
public interface JobStateService {

    /** Creates the initial persistent job record before contacting the worker. */
    UUID start(String toolSlug, UUID userId, String subjectKey, int files, long bytes);

    /** Records a successful job and its downloadable result. */
    ProcessingJob complete(
            UUID id,
            String storageName,
            String tokenHash,
            String filename,
            String mime,
            long outputBytes,
            String metaJson,
            long durationMs,
            LocalDateTime expiresAt);

    /** Records the public failure reason and processing time. */
    void fail(UUID id, String code, String message, long durationMs);

    /** Updates the catalog usage counter for a completed public job. */
    void bumpToolUse(String slug);

    /** Marks an expired job result as unavailable. */
    void expire(UUID id);
}
