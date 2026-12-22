package com.shadowtools.features.usage.controller;

import com.shadowtools.features.usage.dto.filter.ToolUsageFilterRequest;
import com.shadowtools.features.usage.dto.request.UsageCreateRequest;
import com.shadowtools.features.usage.dto.request.UsageDeleteAllRequest;
import com.shadowtools.features.usage.dto.request.UsageExportRequest;
import com.shadowtools.features.usage.dto.request.UsageIdRequest;
import com.shadowtools.features.usage.dto.request.UsageStatsRequest;
import com.shadowtools.features.usage.dto.request.UsageUpdateRequest;
import com.shadowtools.features.usage.dto.response.ToolUsageLogResponse;
import com.shadowtools.features.usage.dto.response.UsageDeleteAllResponse;
import com.shadowtools.features.usage.dto.response.UsageStatsResponse;
import com.shadowtools.features.usage.service.ToolUsageLogService;
import com.shadowtools.features.usage.service.UsageStatsService;
import com.shadowtools.shared.dto.ApiResponse;
import com.shadowtools.shared.dto.PaginationResponse;
import jakarta.servlet.http.HttpServletResponse;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.io.IOException;
import java.time.LocalDateTime;
import java.time.format.DateTimeFormatter;

/**
 * Staff management of tool usage records. Every call is a POST and every input is in the JSON body
 * (ids included), so there are no path or query parameters.
 */
@RestController
@RequestMapping("/api/v1/admin/tool-usage")
@RequiredArgsConstructor
public class AdminToolUsageController {

    private static final DateTimeFormatter FILE_STAMP = DateTimeFormatter.ofPattern("yyyyMMdd-HHmmss");

    private final ToolUsageLogService service;
    private final UsageStatsService statsService;

    @PostMapping("/create")
    public ResponseEntity<ApiResponse<ToolUsageLogResponse>> create(
            @Valid @RequestBody UsageCreateRequest body) {
        return ResponseEntity.status(HttpStatus.CREATED)
                .body(ApiResponse.success("Usage record created successfully", service.create(body)));
    }

    @PostMapping("/get")
    public ResponseEntity<ApiResponse<ToolUsageLogResponse>> get(
            @Valid @RequestBody UsageIdRequest body) {
        return ResponseEntity.ok(
                ApiResponse.success("Usage record retrieved successfully", service.get(body.getId())));
    }

    @PostMapping("/all")
    public ResponseEntity<ApiResponse<PaginationResponse<ToolUsageLogResponse>>> all(
            @Valid @RequestBody(required = false) ToolUsageFilterRequest body) {
        ToolUsageFilterRequest filter = body == null ? new ToolUsageFilterRequest() : body;
        return ResponseEntity.ok(
                ApiResponse.success("Usage records retrieved successfully", service.list(filter)));
    }

    @PostMapping("/update")
    public ResponseEntity<ApiResponse<ToolUsageLogResponse>> update(
            @Valid @RequestBody UsageUpdateRequest body) {
        return ResponseEntity.ok(
                ApiResponse.success("Usage record updated successfully", service.update(body)));
    }

    @PostMapping("/delete")
    public ResponseEntity<ApiResponse<Void>> delete(@Valid @RequestBody UsageIdRequest body) {
        service.delete(body.getId());
        return ResponseEntity.ok(ApiResponse.success("Usage record deleted successfully", null));
    }

    @PostMapping("/delete-all")
    public ResponseEntity<ApiResponse<UsageDeleteAllResponse>> deleteAll(
            @Valid @RequestBody UsageDeleteAllRequest body) {
        return ResponseEntity.ok(
                ApiResponse.success("Usage records deleted successfully", service.deleteAll(body)));
    }

    @PostMapping("/stats")
    public ResponseEntity<ApiResponse<UsageStatsResponse>> stats(
            @Valid @RequestBody(required = false) UsageStatsRequest body) {
        return ResponseEntity.ok(
                ApiResponse.success(
                        "Usage statistics retrieved successfully",
                        statsService.adminStats(body == null ? new UsageStatsRequest() : body)));
    }

    /** CSV of the matching records, written chunk by chunk. */
    @PostMapping("/export")
    public void export(
            @Valid @RequestBody(required = false) UsageExportRequest body,
            HttpServletResponse response)
            throws IOException {
        response.setContentType("text/csv;charset=UTF-8");
        response.setHeader(
                "Content-Disposition",
                "attachment; filename=\"tool-usage-" + FILE_STAMP.format(LocalDateTime.now()) + ".csv\"");
        service.exportCsv(body == null ? new UsageExportRequest() : body, response.getWriter());
    }
}
