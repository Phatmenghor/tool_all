package com.shadowtools.features.admin.controller;

import com.shadowtools.features.admin.dto.AdminDtos.DashboardResponse;
import com.shadowtools.features.admin.service.AdminService;
import com.shadowtools.features.catalog.dto.CatalogDtos.*;
import com.shadowtools.features.catalog.service.CatalogService;
import com.shadowtools.features.jobs.dto.JobDtos.JobResponse;
import com.shadowtools.features.jobs.dto.JobDtos.JobSubmitRequest;
import com.shadowtools.features.jobs.service.JobService;
import com.shadowtools.shared.constants.Access;
import com.shadowtools.shared.dto.ApiResponse;
import com.shadowtools.shared.dto.LocaleQuery;
import com.shadowtools.shared.dto.PaginationResponse;
import com.shadowtools.shared.utils.ClientIpUtils;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.validation.annotation.Validated;
import org.springframework.web.bind.annotation.*;

import java.util.List;
import java.util.Map;
import java.util.UUID;

/** Exposes catalog administration and dashboard endpoints. */
@RestController
@RequestMapping("/api/v1/admin")
@RequiredArgsConstructor
@Validated
@PreAuthorize(Access.ADMIN)
public class AdminController {

    private final AdminService adminService;
    private final CatalogService catalogService;
    private final JobService jobService;

    @GetMapping("/dashboard")
    public ResponseEntity<ApiResponse<DashboardResponse>> dashboard() {
        return ResponseEntity.ok(
                ApiResponse.success("Dashboard retrieved successfully", adminService.dashboard()));
    }

    // ── tools ──
    @PostMapping("/tools/all")
    public ResponseEntity<ApiResponse<PaginationResponse<ToolSummary>>> tools(
            @Valid @RequestBody ToolFilterRequest filter) {
        return ResponseEntity.ok(
                ApiResponse.success(
                        "Tools retrieved successfully", catalogService.searchTools(filter, true)));
    }

    /**
     * Staff preview of ANY non-deleted tool (also PLANNED / unpublished / disabled): detail + guide
     * content + availability flags in one call.
     */
    @GetMapping("/tools/preview/{slug}")
    public ResponseEntity<ApiResponse<AdminToolPreviewResponse>> previewTool(
            @PathVariable @NotBlank @Pattern(regexp = "^[a-z0-9-]+$") @Size(max = 100) String slug,
            @RequestHeader(value = "Accept-Language", required = false) String acceptLang) {
        return ResponseEntity.ok(
                ApiResponse.success(
                        "Tool preview retrieved successfully",
                        adminService.previewTool(slug, LocaleQuery.resolve(null, acceptLang))));
    }

    /**
     * Staff live test: same multipart contract as the public job endpoint, but allowed for tools
     * that are not public.
     */
    @PostMapping(value = "/tools/preview/jobs", consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
    public ResponseEntity<ApiResponse<JobResponse>> previewJob(
            @Valid @ModelAttribute JobSubmitRequest body, HttpServletRequest request) {
        JobResponse job =
                jobService.submitPreview(
                        body.getTool(),
                        body.filesOrEmpty(),
                        body.getOptions(),
                        body.getExtraName(),
                        body.getExtra(),
                        ClientIpUtils.getClientIp(request));
        return ResponseEntity.status(HttpStatus.CREATED)
                .body(ApiResponse.success("Preview processing completed", job));
    }

    @PostMapping("/tools")
    public ResponseEntity<ApiResponse<ToolSummary>> createTool(
            @Valid @RequestBody ToolCreateRequest create) {
        return ResponseEntity.status(HttpStatus.CREATED)
                .body(
                        ApiResponse.success(
                                "Tool created successfully", catalogService.createTool(create)));
    }

    @PutMapping("/tools/{id}")
    public ResponseEntity<ApiResponse<ToolSummary>> updateTool(
            @PathVariable UUID id, @Valid @RequestBody ToolUpdateRequest update) {
        return ResponseEntity.ok(
                ApiResponse.success(
                        "Tool updated successfully", catalogService.updateTool(id, update)));
    }

    @PutMapping("/tools/{id}/translations")
    public ResponseEntity<ApiResponse<Map<String, ToolTranslationDto>>> updateTranslations(
            @PathVariable UUID id, @Valid @RequestBody ToolTranslationsUpdateRequest body) {
        catalogService.updateToolTranslations(id, body);
        return ResponseEntity.ok(
                ApiResponse.success(
                        "Tool texts saved successfully", catalogService.getToolTranslations(id)));
    }

    @DeleteMapping("/tools/{id}")
    public ResponseEntity<ApiResponse<Void>> deleteTool(@PathVariable UUID id) {
        catalogService.deleteTool(id);
        return ResponseEntity.ok(ApiResponse.success("Tool deleted successfully"));
    }

    // ── categories ──
    @GetMapping("/categories")
    public ResponseEntity<ApiResponse<List<CategorySummary>>> categories() {
        return ResponseEntity.ok(
                ApiResponse.success(
                        "Categories retrieved successfully",
                        catalogService.getAllCategoriesForAdmin()));
    }

    @PostMapping("/categories/all")
    public ResponseEntity<ApiResponse<PaginationResponse<CategorySummary>>> searchCategories(
            @Valid @RequestBody CategoryFilterRequest filter) {
        return ResponseEntity.ok(
                ApiResponse.success(
                        "Categories retrieved successfully",
                        catalogService.searchCategories(filter)));
    }

    @PostMapping("/categories")
    public ResponseEntity<ApiResponse<CategorySummary>> createCategory(
            @Valid @RequestBody CategoryCreateRequest create) {
        return ResponseEntity.status(HttpStatus.CREATED)
                .body(
                        ApiResponse.success(
                                "Category created successfully",
                                catalogService.createCategory(create)));
    }

    @PutMapping("/categories/{id}")
    public ResponseEntity<ApiResponse<CategorySummary>> updateCategory(
            @PathVariable UUID id, @Valid @RequestBody CategoryUpdateRequest update) {
        return ResponseEntity.ok(
                ApiResponse.success(
                        "Category updated successfully",
                        catalogService.updateCategory(id, update)));
    }

    @DeleteMapping("/categories/{id}")
    public ResponseEntity<ApiResponse<Void>> deleteCategory(@PathVariable UUID id) {
        catalogService.deleteCategory(id);
        return ResponseEntity.ok(ApiResponse.success("Category deleted successfully"));
    }
}
