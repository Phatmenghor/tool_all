package com.shadowtools.features.admin.controller;

import com.shadowtools.enums.job.JobStatus;
import com.shadowtools.features.audit.service.AuditLogService;
import com.shadowtools.features.auth.repository.UserRepository;
import com.shadowtools.features.catalog.dto.CatalogDtos.*;
import com.shadowtools.features.catalog.repository.ToolDefinitionRepository;
import com.shadowtools.features.catalog.service.CatalogService;
import com.shadowtools.features.jobs.repository.ProcessingJobRepository;
import com.shadowtools.features.jobs.service.JobService;
import com.shadowtools.features.jobs.service.WorkerClient;
import com.shadowtools.features.subscription.repository.SubscriptionPlanRepository;
import com.shadowtools.features.subscription.repository.SubscriptionRepository;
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
    private final SubscriptionPlanRepository planRepository;
    private final SubscriptionRepository subscriptionRepository;
    private final WorkerClient workerClient;
    private final AuditLogService auditLogService;
    private final SecurityUtils securityUtils;
    private final com.shadowtools.features.subscription.service.PlanLimitService planLimitService;

    @PostMapping("/tools/all")
    public ResponseEntity<ApiResponse<PaginationResponse<ToolSummary>>> tools(@Valid @RequestBody ToolFilterRequest filter) {
        return ResponseEntity.ok(ApiResponse.success("Tools retrieved successfully", catalogService.searchTools(filter, true)));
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
