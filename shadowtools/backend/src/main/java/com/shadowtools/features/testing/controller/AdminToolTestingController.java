package com.shadowtools.features.testing.controller;

import com.shadowtools.features.testing.dto.filter.TestFilterRequest;
import com.shadowtools.features.testing.dto.request.ManualReviewRequest;
import com.shadowtools.features.testing.dto.request.TestBulkRequest;
import com.shadowtools.features.testing.dto.response.TestBulkResult;
import com.shadowtools.features.testing.dto.response.TestDetail;
import com.shadowtools.features.testing.dto.response.TestHistoryEntry;
import com.shadowtools.features.testing.dto.response.TestImportResult;
import com.shadowtools.features.testing.dto.response.TestRow;
import com.shadowtools.features.testing.dto.response.TestStats;
import com.shadowtools.features.testing.models.ToolTestAttachment;
import com.shadowtools.features.testing.service.ToolTestingService;
import com.shadowtools.shared.dto.ApiResponse;
import com.shadowtools.shared.dto.PaginationResponse;
import jakarta.validation.Valid;
import java.util.List;
import java.util.UUID;
import lombok.RequiredArgsConstructor;
import org.springframework.http.CacheControl;
import org.springframework.http.ContentDisposition;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.validation.annotation.Validated;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.multipart.MultipartFile;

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

    @PostMapping("/stats")
    public ResponseEntity<ApiResponse<TestStats>> stats(@Valid @RequestBody TestFilterRequest filter) {
        return ok("Testing statistics retrieved successfully", testing.stats(filter));
    }

    @GetMapping("/{toolId}")
    public ResponseEntity<ApiResponse<TestDetail>> detail(@PathVariable UUID toolId) {
        return ok("Testing details retrieved successfully", testing.detail(toolId));
    }

    @GetMapping("/{toolId}/history")
    public ResponseEntity<ApiResponse<List<TestHistoryEntry>>> history(@PathVariable UUID toolId) {
        return ok("Testing history retrieved successfully", testing.history(toolId));
    }

    @PutMapping("/{toolId}/manual")
    public ResponseEntity<ApiResponse<TestRow>> review(
            @PathVariable UUID toolId, @Valid @RequestBody ManualReviewRequest request) {
        return ok("Review saved successfully", testing.review(toolId, request));
    }

    @PostMapping(value = "/{toolId}/attachment", consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
    public ResponseEntity<ApiResponse<Void>> attach(
            @PathVariable UUID toolId, @RequestParam("file") MultipartFile file) {
        testing.attach(toolId, file);
        return ResponseEntity.ok(ApiResponse.success("Attachment saved successfully"));
    }

    @GetMapping("/{toolId}/attachment")
    public ResponseEntity<byte[]> attachment(@PathVariable UUID toolId) {
        ToolTestAttachment a = testing.attachment(toolId);
        return ResponseEntity.ok()
                .contentType(MediaType.parseMediaType(a.getContentType()))
                .cacheControl(CacheControl.noStore())
                .header("X-Content-Type-Options", "nosniff")
                .body(a.getContent());
    }

    @PostMapping("/bulk")
    public ResponseEntity<ApiResponse<TestBulkResult>> bulk(@Valid @RequestBody TestBulkRequest request) {
        return ok("Bulk action completed", testing.bulk(request));
    }

    @PostMapping("/import")
    public ResponseEntity<ApiResponse<TestImportResult>> importEvidence() {
        return ok("Evidence imported", testing.importEvidence());
    }

    @PostMapping("/export")
    public ResponseEntity<byte[]> export(@Valid @RequestBody TestFilterRequest filter) {
        return ResponseEntity.ok()
                .contentType(MediaType.parseMediaType("text/csv;charset=UTF-8"))
                .cacheControl(CacheControl.noStore())
                .header(HttpHeaders.CONTENT_DISPOSITION,
                        ContentDisposition.attachment().filename("tool-testing.csv").build().toString())
                .body(testing.exportCsv(filter));
    }

    private static <T> ResponseEntity<ApiResponse<T>> ok(String message, T data) {
        return ResponseEntity.ok(ApiResponse.success(message, data));
    }
}
