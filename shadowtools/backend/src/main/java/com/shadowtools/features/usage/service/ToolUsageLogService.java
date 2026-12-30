package com.shadowtools.features.usage.service;

import com.shadowtools.features.usage.dto.filter.ToolUsageFilterRequest;
import com.shadowtools.features.usage.dto.request.UsageCreateRequest;
import com.shadowtools.features.usage.dto.request.UsageUpdateRequest;
import com.shadowtools.features.usage.dto.response.ToolUsageLogResponse;
import com.shadowtools.shared.dto.PaginationResponse;

import java.util.UUID;

/** Staff management of usage records. */
public interface ToolUsageLogService {

    ToolUsageLogResponse create(UsageCreateRequest request);

    ToolUsageLogResponse get(UUID id);

    PaginationResponse<ToolUsageLogResponse> list(ToolUsageFilterRequest filter);

    ToolUsageLogResponse update(UsageUpdateRequest request);

    void delete(UUID id);
}
