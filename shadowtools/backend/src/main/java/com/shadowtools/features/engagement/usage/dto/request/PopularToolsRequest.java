package com.shadowtools.features.engagement.usage.dto.request;

import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import lombok.Data;

/** Public popular / trending lists. */
@Data
public class PopularToolsRequest {

    /** Length of the window; trending compares it with the same-length window before it. */
    @Min(value = 1, message = "Days must be at least 1")
    @Max(value = 90, message = "Days cannot exceed 90")
    private Integer days = 7;

    @Min(value = 1, message = "Limit must be at least 1")
    @Max(value = 50, message = "Limit cannot exceed 50")
    private Integer limit = 10;
}
