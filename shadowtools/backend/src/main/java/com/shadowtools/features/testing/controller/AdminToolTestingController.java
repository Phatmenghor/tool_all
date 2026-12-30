package com.shadowtools.features.testing.controller;

import com.shadowtools.features.testing.dto.filter.TestFilterRequest;
import com.shadowtools.features.testing.dto.request.ManualReviewRequest;
import com.shadowtools.features.testing.dto.request.TestBulkRequest;
import com.shadowtools.features.testing.dto.response.TestBulkResult;
import com.shadowtools.features.testing.dto.response.TestDetail;
import com.shadowtools.features.testing.dto.response.TestImportResult;
import com.shadowtools.features.testing.dto.response.TestRow;
import com.shadowtools.features.testing.service.ToolTestingService;
import com.shadowtools.shared.dto.ApiResponse;
import com.shadowtools.shared.dto.PaginationResponse;
import jakarta.validation.Valid;
import java.util.UUID;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.validation.annotation.Validated;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

/** Tool test management. Everything under /api/v1/admin/** requires the admin authority. */
@RestController
@RequestMapping("/api/v1/admin/tool-testing")
@RequiredArgsConstructor
@Validated
public class AdminToolTestingController {

    private final ToolTestingService testing;

    @PostMapping("/all")
    public ResponseEntity<ApiResponse<PaginationResponse<TestRow>>> all(@Valid @RequestBody TestFilterRequest filter) {
        return ok("Testing results retrieved successfully", testing.search(filter));
    }

    @GetMapping("/{toolId}")
    public ResponseEntity<ApiResponse<TestDetail>> detail(@PathVariable UUID toolId) {
        return ok("Testing details retrieved successfully", testing.detail(toolId));
    }

    @PutMapping("/{toolId}/manual")
    public ResponseEntity<ApiResponse<TestRow>> review(
            @PathVariable UUID toolId, @Valid @RequestBody ManualReviewRequest request) {
        return ok("Review saved successfully", testing.review(toolId, request));
    }

    @PostMapping("/bulk")
    public ResponseEntity<ApiResponse<TestBulkResult>> bulk(@Valid @RequestBody TestBulkRequest request) {
        return ok("Bulk action completed", testing.bulk(request));
    }

    @PostMapping("/import")
    public ResponseEntity<ApiResponse<TestImportResult>> importEvidence() {
        return ok("Evidence imported", testing.importEvidence());
    }

    private static <T> ResponseEntity<ApiResponse<T>> ok(String message, T data) {
        return ResponseEntity.ok(ApiResponse.success(message, data));
    }
}
