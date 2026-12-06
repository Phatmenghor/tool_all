package com.shadowtools.features.jobs.service;

import com.shadowtools.features.jobs.dto.JobDtos.*;
import com.shadowtools.shared.dto.PaginationResponse;
import org.springframework.core.io.Resource;
import org.springframework.web.multipart.MultipartFile;

import java.util.List;
import java.util.UUID;

public interface JobService {
    JobResponse submit(String toolSlug, List<MultipartFile> files, String optionsJson, String extraName, MultipartFile extra, String clientIp);

    /** Admin live test: runs any non-deleted tool whose engine exists, bypassing publish / status gates. Does not count public usage. */
    JobResponse submitPreview(String toolSlug, List<MultipartFile> files, String optionsJson, String extraName, MultipartFile extra, String clientIp);

    JobResponse status(UUID id, String token);

    record Download(Resource resource, String filename, String contentType, long size) {}

    Download download(UUID id, String token);

    PaginationResponse<JobResponse> myJobs(JobFilterRequest filter);


    /** Deletes expired result files. Returns number of jobs expired. */
    int cleanupExpired();
}
