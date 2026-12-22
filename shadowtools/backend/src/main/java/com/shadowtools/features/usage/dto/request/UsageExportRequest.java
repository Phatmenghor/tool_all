package com.shadowtools.features.usage.dto.request;

import com.shadowtools.features.usage.dto.filter.ToolUsageFilterRequest;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import lombok.Data;
import lombok.EqualsAndHashCode;

/** CSV export of the records that match the filter (page and sort fields are ignored). */
@Data
@EqualsAndHashCode(callSuper = true)
public class UsageExportRequest extends ToolUsageFilterRequest {

    @Min(value = 1, message = "Max rows must be at least 1")
    @Max(value = 50000, message = "Max rows cannot exceed 50000")
    private Integer maxRows = 50000;
}
