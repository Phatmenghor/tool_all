package com.shadowtools.features.jobs.service;

import com.shadowtools.enums.JobStatus;
import com.shadowtools.features.jobs.models.ProcessingJob;
import com.shadowtools.features.jobs.repository.ProcessingJobRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import java.time.LocalDateTime;
import java.util.UUID;

/** Short transactions for job state changes: each loads the row fresh, so no detached entity is ever merged back. */
public interface JobStateService {

    UUID start(String toolSlug, UUID userId, String subjectKey, int files, long bytes);

    ProcessingJob complete(UUID id, String storageName, String tokenHash, String filename, String mime, long outputBytes, String metaJson,
                                  long durationMs, LocalDateTime expiresAt);

    void fail(UUID id, String code, String message, long durationMs);

    void bumpToolUse(String slug);

    void expire(UUID id);
}
