package com.shadowtools.features.catalog.masterdata.controller;

import com.shadowtools.shared.constants.PathSegments;

import com.shadowtools.shared.constants.ApiPaths;

import com.shadowtools.enums.ToolTestStatus;
import com.shadowtools.features.catalog.masterdata.dto.request.ToolTestStatusRequest;
import com.shadowtools.features.catalog.masterdata.dto.request.ToolTranslationsUpdateRequest;
import com.shadowtools.features.catalog.masterdata.dto.request.ToolUpdateRequest;
import com.shadowtools.features.catalog.masterdata.dto.response.AdminToolPreviewResponse;
import com.shadowtools.features.catalog.masterdata.dto.response.ToolSummary;
import com.shadowtools.features.catalog.masterdata.dto.response.ToolTestStatusResponse;
import com.shadowtools.features.catalog.masterdata.dto.response.ToolTranslationDto;
import com.shadowtools.features.catalog.masterdata.service.AdminService;
import com.shadowtools.features.catalog.masterdata.service.CategoryService;
import com.shadowtools.features.catalog.masterdata.service.ToolTestMarkService;
import com.shadowtools.shared.dto.ApiResponse;
import com.shadowtools.shared.dto.LocaleQuery;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;
import java.util.Map;
import java.util.UUID;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.validation.annotation.Validated;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestHeader;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

/** Exposes tool administration, translation editing and staff preview endpoints. */
@RestController
@RequestMapping(ApiPaths.ADMIN_TOOLS)
@RequiredArgsConstructor
@Validated
public class AdminToolController {

    private final AdminService adminService;
    private final CategoryService categoryService;
    private final ToolTestMarkService testMarkService;

    @GetMapping("/preview/{slug}")
    public ResponseEntity<ApiResponse<AdminToolPreviewResponse>> previewTool(
            @PathVariable @NotBlank @Pattern(regexp = "^[a-z0-9-]+$") @Size(max = 100) String slug,
            @RequestHeader(value = "Accept-Language", required = false) String acceptLang) {
        return ResponseEntity.ok(
                ApiResponse.success(
                        "Tool preview retrieved successfully",
                        adminService.previewTool(slug, LocaleQuery.resolve(null, acceptLang))));
    }

    @PutMapping(PathSegments.ID)
    public ResponseEntity<ApiResponse<ToolSummary>> updateTool(
            @PathVariable UUID id, @Valid @RequestBody ToolUpdateRequest update) {
        return ResponseEntity.ok(
                ApiResponse.success(
                        "Tool updated successfully", categoryService.updateTool(id, update)));
    }

    @PutMapping("/{id}/test-status")
    public ResponseEntity<ApiResponse<ToolTestStatusResponse>> setTestStatus(
            @PathVariable UUID id, @Valid @RequestBody ToolTestStatusRequest body) {
        return ResponseEntity.ok(
                ApiResponse.success(
                        "Test status saved successfully",
                        testMarkService.set(id, ToolTestStatus.valueOf(body.status()))));
    }

    @PutMapping("/{id}/translations")
    public ResponseEntity<ApiResponse<Map<String, ToolTranslationDto>>> updateTranslations(
            @PathVariable UUID id, @Valid @RequestBody ToolTranslationsUpdateRequest body) {
        categoryService.updateToolTranslations(id, body);
        return ResponseEntity.ok(
                ApiResponse.success(
                        "Tool texts saved successfully", categoryService.getToolTranslations(id)));
    }

    @DeleteMapping(PathSegments.ID)
    public ResponseEntity<ApiResponse<Void>> deleteTool(@PathVariable UUID id) {
        categoryService.deleteTool(id);
        return ResponseEntity.ok(ApiResponse.success("Tool deleted successfully"));
    }
}
