package com.shadowtools.features.jobs.mapper;

import com.shadowtools.features.jobs.dto.response.JobResponse;
import com.shadowtools.features.jobs.models.ProcessingJob;
import org.mapstruct.Mapper;
import org.mapstruct.Mapping;
import org.mapstruct.ReportingPolicy;

/** Maps job state and result metadata to API responses. */
@Mapper(componentModel = "spring", unmappedTargetPolicy = ReportingPolicy.ERROR)
public interface JobMapper {

    /**
     * {@code token} is the plain download token: only known right after submit; history entries
     * pass null (no link).
     */
    @Mapping(target = "id", source = "job.id")
    @Mapping(target = "tool", source = "job.toolSlug")
    @Mapping(target = "status", source = "job.status")
    @Mapping(target = "filename", source = "job.resultFilename")
    @Mapping(target = "contentType", source = "job.resultMime")
    @Mapping(target = "sizeBytes", source = "job.outputBytes")
    @Mapping(target = "metaJson", source = "job.metaJson")
    @Mapping(
            target = "downloadUrl",
            expression =
                    "java(token == null ? null : \"/api/v1/public/jobs/\" + job.getId() +"
                            + " \"/download?token=\" + token)")
    @Mapping(target = "expiresAt", source = "job.expiresAt")
    @Mapping(target = "errorCode", source = "job.errorCode")
    @Mapping(target = "errorMessage", source = "job.errorMessage")
    @Mapping(target = "durationMs", source = "job.durationMs")
    @Mapping(target = "createdAt", source = "job.createdAt")
    JobResponse toResponse(ProcessingJob job, String token);
}
