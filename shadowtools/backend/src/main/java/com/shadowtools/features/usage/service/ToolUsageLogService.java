package com.shadowtools.features.usage.service;

import com.shadowtools.features.usage.dto.filter.ToolUsageFilterRequest;
import com.shadowtools.features.usage.dto.request.UsageCreateRequest;
import com.shadowtools.features.usage.dto.request.UsageDeleteAllRequest;
import com.shadowtools.features.usage.dto.request.UsageExportRequest;
import com.shadowtools.features.usage.dto.request.UsageUpdateRequest;
import com.shadowtools.features.usage.dto.response.ToolUsageLogResponse;
import com.shadowtools.features.usage.dto.response.UsageDeleteAllResponse;
import com.shadowtools.shared.dto.PaginationResponse;

import java.io.IOException;
import java.io.Writer;
import java.util.UUID;

/** Staff management of usage records. */
public interface ToolUsageLogService {

    ToolUsageLogResponse create(UsageCreateRequest request);

    ToolUsageLogResponse get(UUID id);

    PaginationResponse<ToolUsageLogResponse> list(ToolUsageFilterRequest filter);

    ToolUsageLogResponse update(UsageUpdateRequest request);

    void delete(UUID id);

    UsageDeleteAllResponse deleteAll(UsageDeleteAllRequest request);

    /** Writes the matching records as CSV, at most {@code maxRows}. */
    void exportCsv(UsageExportRequest request, Writer out) throws IOException;
}
