package com.shadowtools.features.jobs.dto.filter;

import com.shadowtools.enums.JobStatus;
import com.shadowtools.shared.dto.BaseFilterRequest;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;
import lombok.Data;
import lombok.EqualsAndHashCode;

/** Filters and pagination for processing history. */
@Data
@EqualsAndHashCode(callSuper = true)
public class JobFilterRequest extends BaseFilterRequest {

    private JobStatus status;

    @Size(max = 100)
    @Pattern(regexp = "^[a-z0-9-]*$", message = "Invalid slug")
    private String toolSlug;
}
