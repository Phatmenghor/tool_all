package com.shadowtools.features.admin.controller;

import com.shadowtools.enums.job.JobStatus;
import com.shadowtools.features.audit.service.AuditLogService;
import com.shadowtools.features.auth.repository.UserRepository;
import com.shadowtools.features.catalog.dto.CatalogDtos.*;
import com.shadowtools.features.catalog.repository.ToolDefinitionRepository;
import com.shadowtools.features.catalog.service.CatalogService;
import com.shadowtools.features.catalog.service.ToolContentService;
import com.shadowtools.features.catalog.service.ToolUsability;
import com.shadowtools.features.jobs.dto.JobDtos.JobResponse;
import com.shadowtools.shared.utils.ClientIpUtils;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.web.multipart.MultipartFile;
import com.shadowtools.features.jobs.repository.ProcessingJobRepository;
import com.shadowtools.features.jobs.service.JobService;
import com.shadowtools.features.jobs.service.WorkerClient;
import com.shadowtools.security.SecurityUtils;
import com.shadowtools.shared.constants.Access;
import com.shadowtools.shared.dto.ApiResponse;
import com.shadowtools.shared.dto.PaginationResponse;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.data.domain.PageRequest;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.validation.annotation.Validated;
import org.springframework.web.bind.annotation.*;

import java.time.LocalDateTime;
import java.util.*;

/** Staff endpoints: catalog management and the dashboard. */
@RestController
@RequestMapping("/api/v1/admin")
@RequiredArgsConstructor
@Validated
@PreAuthorize(Access.ADMIN)
public class AdminController {

    private final CatalogService catalogService;
    private final JobService jobService;
    private final ProcessingJobRepository jobRepository;
    private final ToolDefinitionRepository toolRepository;
    private final UserRepository userRepository;
    private final WorkerClient workerClient;
    private final AuditLogService auditLogService;
    private final SecurityUtils securityUtils;
    private final ToolUsability toolUsability;
    private final ToolContentService toolContentService;

    @PostMapping("/tools/all")
    public ResponseEntity<ApiResponse<PaginationResponse<ToolSummary>>> tools(@Valid @RequestBody ToolFilterRequest filter) {
        return ResponseEntity.ok(ApiResponse.success("Tools retrieved successfully", catalogService.searchTools(filter, true)));
    }

    /** Staff preview of ANY non-deleted tool (also PLANNED / unpublished / disabled): detail + guide content + availability flags in one call. */
    @GetMapping("/tools/preview/{slug}")
    @Transactional(readOnly = true)
    public ResponseEntity<ApiResponse<AdminToolPreviewResponse>> previewTool(
            @PathVariable @NotBlank @Pattern(regexp = "^[a-z0-9-]+$") @Size(max = 100) String slug,
            @RequestHeader(value = "Accept-Language", required = false) String acceptLang) {
        ToolDetail detail = catalogService.getToolForAdmin(slug, normLocale(acceptLang));
        var content = toolContentService.getPreviewContent(slug);
        var def = toolRepository.findBySlug(slug).stream().filter(x -> !Boolean.TRUE.equals(x.getIsDeleted())).findFirst().orElseThrow();
        AdminToolPreviewResponse out = new AdminToolPreviewResponse(detail, toolUsability.isEngineAvailable(def), toolUsability.isPubliclyVisibleAndUsable(def),
                toolUsability.effectiveEngineCode(def), toolUsability.effectiveStrategy(def), content,
                catalogService.getToolTranslations(def.getId()),
                Boolean.TRUE.equals(def.getPublished()), Boolean.TRUE.equals(def.getEnabled()), Boolean.TRUE.equals(def.getActive()));
        return ResponseEntity.ok(ApiResponse.success("Tool preview retrieved successfully", out));
    }

    @PutMapping("/tools/{id}/translations")
    public ResponseEntity<ApiResponse<Map<String, ToolTranslationDto>>> updateTranslations(@PathVariable UUID id, @Valid @RequestBody ToolTranslationsUpdate body) {
        catalogService.updateToolTranslations(id, body);
        return ResponseEntity.ok(ApiResponse.success("Tool texts saved successfully", catalogService.getToolTranslations(id)));
    }

    @PutMapping("/tools/{id}/definition")
    public ResponseEntity<ApiResponse<Void>> updateDefinition(@PathVariable UUID id, @Valid @RequestBody ToolDefinitionUpdate body) {
        catalogService.updateToolDefinition(id, body.definition());
        return ResponseEntity.ok(ApiResponse.success("Tool definition saved successfully"));
    }

    /** Staff live test: same multipart contract as the public job endpoint, but allowed for tools that are not public. */
    @PostMapping(value = "/tools/preview/jobs", consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
    public ResponseEntity<ApiResponse<JobResponse>> previewJob(
            @RequestParam("tool") @NotBlank @Pattern(regexp = "^[a-z0-9-]+$") @Size(max = 100) String tool,
            @RequestParam(value = "options", required = false) @Size(max = 2_100_000) String options,
            @RequestPart(value = "files", required = false) List<MultipartFile> files,
            @RequestParam(value = "extraName", required = false) @Size(max = 60) String extraName,
            @RequestPart(value = "extra", required = false) MultipartFile extra,
            HttpServletRequest request) {
        JobResponse job = jobService.submitPreview(tool, files == null ? List.of() : files, options, extraName, extra, ClientIpUtils.getClientIp(request));
        return ResponseEntity.status(HttpStatus.CREATED).body(ApiResponse.success("Preview processing completed", job));
    }

    private static String normLocale(String acceptLang) {
        if (acceptLang == null) return "en";
        String low = acceptLang.trim().toLowerCase(Locale.ROOT);
        return low.startsWith("km") || low.startsWith("kh") ? "kh" : "en";
    }

    @PutMapping("/tools/{id}")
    public ResponseEntity<ApiResponse<ToolSummary>> updateTool(@PathVariable UUID id, @Valid @RequestBody ToolAdminUpdate update) {
        return ResponseEntity.ok(ApiResponse.success("Tool updated successfully", catalogService.updateTool(id, update)));
    }

    @PostMapping("/tools")
    public ResponseEntity<ApiResponse<ToolSummary>> createTool(@Valid @RequestBody ToolCreate create) {
        return ResponseEntity.status(org.springframework.http.HttpStatus.CREATED).body(ApiResponse.success("Tool created successfully", catalogService.createTool(create)));
    }

    @DeleteMapping("/tools/{id}")
    public ResponseEntity<ApiResponse<Void>> deleteTool(@PathVariable UUID id) {
        catalogService.deleteTool(id);
        return ResponseEntity.ok(ApiResponse.success("Tool deleted successfully"));
    }

    @PostMapping("/categories/all")
    public ResponseEntity<ApiResponse<PaginationResponse<CategorySummary>>> searchCategories(@Valid @RequestBody CategoryFilterRequest filter) {
        return ResponseEntity.ok(ApiResponse.success("Categories retrieved successfully", catalogService.searchCategories(filter)));
    }

    @PostMapping("/categories")
    public ResponseEntity<ApiResponse<CategorySummary>> createCategory(@Valid @RequestBody CategoryCreate create) {
        return ResponseEntity.status(org.springframework.http.HttpStatus.CREATED).body(ApiResponse.success("Category created successfully", catalogService.createCategory(create)));
    }

    @DeleteMapping("/categories/{id}")
    public ResponseEntity<ApiResponse<Void>> deleteCategory(@PathVariable UUID id) {
        catalogService.deleteCategory(id);
        return ResponseEntity.ok(ApiResponse.success("Category deleted successfully"));
    }

    @GetMapping("/categories")
    public ResponseEntity<ApiResponse<List<CategorySummary>>> categories() {
        return ResponseEntity.ok(ApiResponse.success("Categories retrieved successfully", catalogService.getAllCategoriesForAdmin()));
    }

    @PutMapping("/categories/{id}")
    public ResponseEntity<ApiResponse<CategorySummary>> updateCategory(@PathVariable UUID id, @Valid @RequestBody CategoryAdminUpdate update) {
        return ResponseEntity.ok(ApiResponse.success("Category updated successfully", catalogService.updateCategory(id, update)));
    }

    public record Dashboard(long users, long jobsLast24h, Map<String, Long> jobsByStatus7d, List<Map<String, Object>> topTools7d,
                            Map<String, Long> toolsByStatus, Map<String, Boolean> workerTools, boolean workerReachable) {}

    @GetMapping("/dashboard")
    @Transactional(readOnly = true)
    public ResponseEntity<ApiResponse<Dashboard>> dashboard() {
        LocalDateTime week = LocalDateTime.now().minusDays(7);
        Map<String, Long> byStatus = new LinkedHashMap<>();
        for (JobStatus s : JobStatus.values()) byStatus.put(s.name(), 0L);
        jobRepository.statusCounts(week).forEach(r -> byStatus.put(r[0].toString(), ((Number) r[1]).longValue()));
        List<Map<String, Object>> top = new ArrayList<>();
        jobRepository.topTools(week, PageRequest.of(0, 10)).forEach(r -> top.add(Map.of("tool", r[0], "jobs", ((Number) r[1]).longValue())));
        Map<String, Long> toolStatus = new LinkedHashMap<>();
        toolRepository.findAllActive().forEach(t -> toolStatus.merge(t.getStatus().name(), 1L, Long::sum));
        Map<String, Boolean> worker = workerClient.availableTools();
        return ResponseEntity.ok(ApiResponse.success("Dashboard retrieved successfully", new Dashboard(userRepository.countByIsDeletedFalse(),
                jobRepository.countByCreatedAtAfter(LocalDateTime.now().minusHours(24)), byStatus, top, toolStatus, worker, !worker.isEmpty())));
    }
}
