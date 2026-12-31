package com.shadowtools.features.engagement.usage.controller;

import com.shadowtools.shared.constants.PathSegments;

import com.shadowtools.shared.constants.ApiPaths;

import com.shadowtools.shared.dto.IdRequest;
import com.shadowtools.features.engagement.usage.dto.filter.ToolUsageFilterRequest;
import com.shadowtools.features.engagement.usage.dto.request.UsageCreateRequest;
import com.shadowtools.features.engagement.usage.dto.request.UsageStatsRequest;
import com.shadowtools.features.engagement.usage.dto.request.UsageUpdateRequest;
import com.shadowtools.features.engagement.usage.dto.response.ToolUsageLogResponse;
import com.shadowtools.features.engagement.usage.dto.response.UsageStatsResponse;
import com.shadowtools.features.engagement.usage.service.ToolUsageLogService;
import com.shadowtools.features.engagement.usage.service.UsageStatsService;
import com.shadowtools.shared.dto.ApiResponse;
import com.shadowtools.shared.dto.PaginationResponse;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

/**
 * Staff management of tool usage records. Every call is a POST and every input is in the JSON body
 * (ids included), so there are no path or query parameters.
 */
@RestController
@RequestMapping(ApiPaths.ADMIN_TOOL_USAGE)
@RequiredArgsConstructor
public class AdminToolUsageController {

    private final ToolUsageLogService service;
    private final UsageStatsService statsService;

    @PostMapping(PathSegments.CREATE)
    public ResponseEntity<ApiResponse<ToolUsageLogResponse>> create(
            @Valid @RequestBody UsageCreateRequest body) {
        return ResponseEntity.status(HttpStatus.CREATED)
                .body(ApiResponse.success("Usage record created successfully", service.create(body)));
    }

    @PostMapping(PathSegments.ALL)
    public ResponseEntity<ApiResponse<PaginationResponse<ToolUsageLogResponse>>> all(
            @Valid @RequestBody(required = false) ToolUsageFilterRequest body) {
        ToolUsageFilterRequest filter = body == null ? new ToolUsageFilterRequest() : body;
        return ResponseEntity.ok(
                ApiResponse.success("Usage records retrieved successfully", service.list(filter)));
    }

    @PostMapping(PathSegments.UPDATE)
    public ResponseEntity<ApiResponse<ToolUsageLogResponse>> update(
            @Valid @RequestBody UsageUpdateRequest body) {
        return ResponseEntity.ok(
                ApiResponse.success("Usage record updated successfully", service.update(body)));
    }

    @PostMapping(PathSegments.DELETE)
    public ResponseEntity<ApiResponse<Void>> delete(@Valid @RequestBody IdRequest body) {
        service.delete(body.getId());
        return ResponseEntity.ok(ApiResponse.success("Usage record deleted successfully", null));
    }

    @PostMapping(PathSegments.STATS)
    public ResponseEntity<ApiResponse<UsageStatsResponse>> stats(
            @Valid @RequestBody(required = false) UsageStatsRequest body) {
        return ResponseEntity.ok(
                ApiResponse.success(
                        "Usage statistics retrieved successfully",
                        statsService.adminStats(body == null ? new UsageStatsRequest() : body)));
    }
}
