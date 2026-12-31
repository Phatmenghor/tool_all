package com.shadowtools.features.engagement.usage.service;

import com.shadowtools.features.engagement.usage.dto.filter.ToolUsageFilterRequest;
import com.shadowtools.features.engagement.usage.dto.request.UsageCreateRequest;
import com.shadowtools.features.engagement.usage.dto.request.UsageUpdateRequest;
import com.shadowtools.features.engagement.usage.dto.response.ToolUsageLogResponse;
import com.shadowtools.shared.dto.PaginationResponse;

import java.util.UUID;

/** Staff management of usage records. */
public interface ToolUsageLogService {

    ToolUsageLogResponse create(UsageCreateRequest request);

    PaginationResponse<ToolUsageLogResponse> list(ToolUsageFilterRequest filter);

    ToolUsageLogResponse update(UsageUpdateRequest request);

    void delete(UUID id);
}
