package com.shadowtools.features.engagement.usage.dto.request;

import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import lombok.Data;

/** Admin dashboard window. */
@Data
public class UsageStatsRequest {

    @Min(value = 1, message = "Days must be at least 1")
    @Max(value = 365, message = "Days cannot exceed 365")
    private Integer days = 30;

    @Min(value = 1, message = "Limit must be at least 1")
    @Max(value = 50, message = "Limit cannot exceed 50")
    private Integer limit = 10;

    /** True counts test rows too (they are always left out of public lists). */
    private Boolean includeTest = false;
}
