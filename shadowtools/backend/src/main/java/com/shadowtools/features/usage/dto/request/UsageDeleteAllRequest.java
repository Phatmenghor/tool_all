package com.shadowtools.features.usage.dto.request;

import com.shadowtools.features.usage.dto.filter.ToolUsageFilterRequest;
import lombok.Data;
import lombok.EqualsAndHashCode;

/** Deletes every record that matches the filter; {@code confirm} must be true. */
@Data
@EqualsAndHashCode(callSuper = true)
public class UsageDeleteAllRequest extends ToolUsageFilterRequest {

    private Boolean confirm;
}
