package com.shadowtools.features.masterdata.controller;

import com.shadowtools.features.jobs.dto.request.JobSubmitRequest;
import com.shadowtools.features.jobs.dto.response.JobResponse;
import com.shadowtools.features.jobs.service.JobService;
import com.shadowtools.features.masterdata.dto.filter.ToolFilterRequest;
import com.shadowtools.features.masterdata.dto.request.ToolCreateRequest;
import com.shadowtools.features.masterdata.dto.request.ToolTranslationsUpdateRequest;
import com.shadowtools.features.masterdata.dto.request.ToolUpdateRequest;
import com.shadowtools.features.masterdata.dto.response.AdminToolPreviewResponse;
import com.shadowtools.features.masterdata.dto.response.ToolSummary;
import com.shadowtools.features.masterdata.dto.response.ToolTranslationDto;
import com.shadowtools.features.masterdata.service.AdminService;
import com.shadowtools.features.masterdata.service.CatalogService;
import com.shadowtools.shared.dto.ApiResponse;
import com.shadowtools.shared.dto.LocaleQuery;
import com.shadowtools.shared.dto.PaginationResponse;
import com.shadowtools.shared.utils.ClientIpUtils;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;
import java.util.Map;
import java.util.UUID;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.validation.annotation.Validated;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.ModelAttribute;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestHeader;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

/** Exposes tool administration, translation editing and staff preview endpoints. */
@RestController
@RequestMapping("/api/v1/admin/tools")
@RequiredArgsConstructor
@Validated
public class AdminToolController {

    private final AdminService adminService;
    private final CatalogService catalogService;
    private final JobService jobService;

    @PostMapping("/all")
    public ResponseEntity<ApiResponse<PaginationResponse<ToolSummary>>> tools(
            @Valid @RequestBody ToolFilterRequest filter) {
        return ResponseEntity.ok(
                ApiResponse.success(
                        "Tools retrieved successfully", catalogService.searchTools(filter, true)));
    }

    @GetMapping("/{id}")
    public ResponseEntity<ApiResponse<ToolSummary>> getTool(@PathVariable UUID id) {
        return ResponseEntity.ok(
                ApiResponse.success("Tool retrieved successfully", catalogService.getToolById(id)));
    }

    @GetMapping("/preview/{slug}")
    public ResponseEntity<ApiResponse<AdminToolPreviewResponse>> previewTool(
            @PathVariable @NotBlank @Pattern(regexp = "^[a-z0-9-]+$") @Size(max = 100) String slug,
            @RequestHeader(value = "Accept-Language", required = false) String acceptLang) {
        return ResponseEntity.ok(
                ApiResponse.success(
                        "Tool preview retrieved successfully",
                        adminService.previewTool(slug, LocaleQuery.resolve(null, acceptLang))));
    }

    @PostMapping(value = "/preview/jobs", consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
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

    @PostMapping
    public ResponseEntity<ApiResponse<ToolSummary>> createTool(
            @Valid @RequestBody ToolCreateRequest create) {
        return ResponseEntity.status(HttpStatus.CREATED)
                .body(
                        ApiResponse.success(
                                "Tool created successfully", catalogService.createTool(create)));
    }

    @PutMapping("/{id}")
    public ResponseEntity<ApiResponse<ToolSummary>> updateTool(
            @PathVariable UUID id, @Valid @RequestBody ToolUpdateRequest update) {
        return ResponseEntity.ok(
                ApiResponse.success(
                        "Tool updated successfully", catalogService.updateTool(id, update)));
    }

    @PutMapping("/{id}/translations")
    public ResponseEntity<ApiResponse<Map<String, ToolTranslationDto>>> updateTranslations(
            @PathVariable UUID id, @Valid @RequestBody ToolTranslationsUpdateRequest body) {
        catalogService.updateToolTranslations(id, body);
        return ResponseEntity.ok(
                ApiResponse.success(
                        "Tool texts saved successfully", catalogService.getToolTranslations(id)));
    }

    @DeleteMapping("/{id}")
    public ResponseEntity<ApiResponse<Void>> deleteTool(@PathVariable UUID id) {
        catalogService.deleteTool(id);
        return ResponseEntity.ok(ApiResponse.success("Tool deleted successfully"));
    }
}
