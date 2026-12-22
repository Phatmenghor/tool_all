package com.shadowtools.features.jobs.service.impl;

import com.shadowtools.enums.JobStatus;
import com.shadowtools.features.masterdata.repository.ToolDefinitionRepository;
import com.shadowtools.features.jobs.models.ProcessingJob;
import com.shadowtools.features.jobs.repository.ProcessingJobRepository;
import com.shadowtools.features.jobs.service.JobStateService;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDateTime;
import java.util.UUID;

/** Persists processing job state transitions in dedicated transactions. */
@Service
@RequiredArgsConstructor
public class JobStateServiceImpl implements JobStateService {

    private final ProcessingJobRepository jobRepository;
    private final ToolDefinitionRepository
            toolRepository;

    @Override
    @Transactional
    public UUID start(String toolSlug, UUID userId, String subjectKey, int files, long bytes) {
        ProcessingJob job = new ProcessingJob();
        job.setToolSlug(toolSlug);
        job.setUserId(userId);
        job.setSubjectKey(subjectKey);
        job.setStatus(JobStatus.PROCESSING);
        job.setInputFiles(files);
        job.setInputBytes(bytes);
        return jobRepository.save(job).getId();
    }

    @Override
    @Transactional
    public ProcessingJob complete(
            UUID id,
            String storageName,
            String tokenHash,
            String filename,
            String mime,
            long outputBytes,
            String metaJson,
            long durationMs,
            LocalDateTime expiresAt) {
        ProcessingJob job = jobRepository.findById(id).orElseThrow();
        job.setStatus(JobStatus.COMPLETED);
        job.setStorageName(storageName);
        job.setTokenHash(tokenHash);
        job.setResultFilename(filename);
        job.setResultMime(mime);
        job.setOutputBytes(outputBytes);
        job.setMetaJson(metaJson);
        job.setDurationMs(durationMs);
        job.setCompletedAt(LocalDateTime.now());
        job.setExpiresAt(expiresAt);
        return jobRepository.save(job);
    }

    @Override
    @Transactional
    public void fail(UUID id, String code, String message, long durationMs) {
        jobRepository
                .findById(id)
                .ifPresent(
                        job -> {
                            job.setStatus(JobStatus.FAILED);
                            job.setErrorCode(code);
                            job.setErrorMessage(
                                    message == null
                                            ? null
                                            : message.substring(
                                                    0, Math.min(message.length(), 500)));
                            job.setDurationMs(durationMs);
                            job.setCompletedAt(LocalDateTime.now());
                            jobRepository.save(job);
                        });
    }

    @Override
    @Transactional
    public void bumpToolUse(String slug) {
        toolRepository.incrementUse(slug);
    }

    @Override
    @Transactional
    public void expire(UUID id) {
        jobRepository
                .findById(id)
                .ifPresent(
                        job -> {
                            job.setStatus(JobStatus.EXPIRED);
                            job.setStorageName(null);
                            job.setTokenHash(null);
                            jobRepository.save(job);
                        });
    }
}
