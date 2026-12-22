package com.shadowtools.features.jobs.service;

import com.shadowtools.features.jobs.dto.filter.JobFilterRequest;
import com.shadowtools.features.jobs.dto.response.JobResponse;
import com.shadowtools.shared.dto.PaginationResponse;
import lombok.Value;
import org.springframework.core.io.Resource;
import org.springframework.web.multipart.MultipartFile;

import java.util.List;
import java.util.UUID;

/** Defines job submission, result access, processing history and cleanup. */
public interface JobService {

    @Value
    static class Download {
        Resource resource;
        String filename;
        String contentType;
        long size;
    }

    // ───────────────────────── submit ─────────────────────────

    /** Validates and processes a public tool submission synchronously. */
    JobResponse submit(
            String toolSlug,
            List<MultipartFile> files,
            String optionsJson,
            String extraName,
            MultipartFile extra,
            String clientIp);

    /** Runs a staff preview without incrementing public usage counts. */
    JobResponse submitPreview(
            String toolSlug,
            List<MultipartFile> files,
            String optionsJson,
            String extraName,
            MultipartFile extra,
            String clientIp);

    // ───────────────────────── read / download ─────────────────────────

    /** Returns the status of a job authorized by ownership or result token. */
    JobResponse status(UUID id, String token);

    /** Returns a live result for a job authorized by ownership or result token. */
    Download download(UUID id, String token);

    /** Returns paginated processing history for the signed-in user. */
    PaginationResponse<JobResponse> myJobs(JobFilterRequest f);

    // ───────────────────────── cleanup ─────────────────────────

    /** Expires job results and removes files eligible for cleanup. */
    int cleanupExpired();
}
