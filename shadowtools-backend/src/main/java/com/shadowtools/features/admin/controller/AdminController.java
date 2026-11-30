package com.shadowtools.features.admin.controller;

import com.shadowtools.enums.billing.SubscriptionStatus;
import com.shadowtools.enums.job.JobStatus;
import com.shadowtools.enums.user.Plan;
import com.shadowtools.exception.BusinessException;
import com.shadowtools.features.audit.service.AuditLogService;
import com.shadowtools.features.auth.models.User;
import com.shadowtools.features.auth.repository.UserRepository;
import com.shadowtools.features.catalog.dto.CatalogDtos.*;
import com.shadowtools.features.catalog.repository.ToolDefinitionRepository;
import com.shadowtools.features.catalog.service.CatalogService;
import com.shadowtools.features.jobs.dto.JobDtos.JobFilterRequest;
import com.shadowtools.features.jobs.dto.JobDtos.JobResponse;
import com.shadowtools.features.jobs.repository.ProcessingJobRepository;
import com.shadowtools.features.jobs.service.JobService;
import com.shadowtools.features.jobs.service.WorkerClient;
import com.shadowtools.features.subscription.models.Subscription;
import com.shadowtools.features.subscription.models.SubscriptionPlan;
import com.shadowtools.features.subscription.repository.SubscriptionPlanRepository;
import com.shadowtools.features.subscription.repository.SubscriptionRepository;
import com.shadowtools.security.SecurityUtils;
import com.shadowtools.shared.constants.RoleConstants;
import com.shadowtools.shared.dto.ApiResponse;
import com.shadowtools.shared.dto.PaginationResponse;
import jakarta.validation.Valid;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import lombok.Data;
import lombok.RequiredArgsConstructor;
import org.springframework.data.domain.PageRequest;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.validation.annotation.Validated;
import org.springframework.web.bind.annotation.*;

import java.time.LocalDateTime;
import java.util.*;

/** Staff endpoints: catalog management, job monitoring, dashboard, plans and manual plan grants. */
@RestController
@RequestMapping("/api/v1/admin")
@RequiredArgsConstructor
@Validated
@PreAuthorize(RoleConstants.STAFF)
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

    @PostMapping("/tools/all")
    public ResponseEntity<ApiResponse<PaginationResponse<ToolSummary>>> tools(@Valid @RequestBody ToolFilterRequest filter) {
        return ResponseEntity.ok(ApiResponse.success("Tools retrieved successfully", catalogService.searchTools(filter, true)));
    }

    @PutMapping("/tools/{id}")
    public ResponseEntity<ApiResponse<ToolSummary>> updateTool(@PathVariable UUID id, @Valid @RequestBody ToolAdminUpdate update) {
        return ResponseEntity.ok(ApiResponse.success("Tool updated successfully", catalogService.updateTool(id, update)));
    }

    @GetMapping("/categories")
    public ResponseEntity<ApiResponse<List<CategorySummary>>> categories() {
        return ResponseEntity.ok(ApiResponse.success("Categories retrieved successfully", catalogService.getAllCategoriesForAdmin()));
    }

    @PutMapping("/categories/{id}")
    public ResponseEntity<ApiResponse<CategorySummary>> updateCategory(@PathVariable UUID id, @Valid @RequestBody CategoryAdminUpdate update) {
        return ResponseEntity.ok(ApiResponse.success("Category updated successfully", catalogService.updateCategory(id, update)));
    }

    @PostMapping("/jobs/all")
    public ResponseEntity<ApiResponse<PaginationResponse<JobResponse>>> jobs(@Valid @RequestBody JobFilterRequest filter) {
        return ResponseEntity.ok(ApiResponse.success("Jobs retrieved successfully", jobService.allJobs(filter)));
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

    // ── plans & manual grants (ADMIN only) ──
    @GetMapping("/plans")
    public ResponseEntity<ApiResponse<List<SubscriptionPlan>>> plans() {
        return ResponseEntity.ok(ApiResponse.success("Plans retrieved successfully", planRepository.findByIsDeletedFalseOrderBySortOrderAsc()));
    }

    @Data
    public static class PlanUpdate {
        @Min(0) private Integer priceCents;
        @Min(1) @Max(2000) private Integer maxFileMb;
        @Min(1) @Max(5000) private Integer maxPages;
        @Min(1) private Integer jobsPerDay;
        private Boolean adsEnabled;
        private Boolean premiumTools;
    }

    @PutMapping("/plans/{code}")
    @PreAuthorize(RoleConstants.ADMIN_ONLY)
    @Transactional
    public ResponseEntity<ApiResponse<SubscriptionPlan>> updatePlan(@PathVariable String code, @Valid @RequestBody PlanUpdate u) {
        SubscriptionPlan p = planRepository.findByCode(code.toUpperCase()).orElseThrow(() -> BusinessException.notFound("Plan not found"));
        if (u.getPriceCents() != null) p.setPriceCents(u.getPriceCents());
        if (u.getMaxFileMb() != null) p.setMaxFileMb(u.getMaxFileMb());
        if (u.getMaxPages() != null) p.setMaxPages(u.getMaxPages());
        if (u.getJobsPerDay() != null) p.setJobsPerDay(u.getJobsPerDay());
        if (u.getAdsEnabled() != null) p.setAdsEnabled(u.getAdsEnabled());
        if (u.getPremiumTools() != null) p.setPremiumTools(u.getPremiumTools());
        planRepository.save(p);
        auditLogService.record(securityUtils.getCurrentUser().getEmail(), "UPDATE", "PLAN", p.getCode(), "limits/price changed");
        return ResponseEntity.ok(ApiResponse.success("Plan updated successfully", p));
    }

    @Data
    public static class GrantRequest {
        @NotNull private UUID userId;
        @NotNull private Plan plan;
        @Min(1) @Max(36) private int months = 1;
    }

    /** Grants a plan without payment (manual provider). Used until a real provider is integrated, and for enterprise deals. */
    @PostMapping("/subscriptions/grant")
    @PreAuthorize(RoleConstants.ADMIN_ONLY)
    @Transactional
    public ResponseEntity<ApiResponse<Subscription>> grant(@Valid @RequestBody GrantRequest r) {
        User u = userRepository.findByIdAndIsDeletedFalse(r.getUserId()).orElseThrow(() -> BusinessException.notFound("User not found"));
        subscriptionRepository.findByUserIdAndIsDeletedFalseOrderByCreatedAtDesc(u.getId()).stream()
                .filter(s -> s.getStatus() == SubscriptionStatus.ACTIVE).forEach(s -> { s.setStatus(SubscriptionStatus.CANCELED); subscriptionRepository.save(s); });
        Subscription s = new Subscription();
        s.setUserId(u.getId());
        s.setPlanCode(r.getPlan().name());
        s.setProvider("MANUAL");
        s.setPeriodStart(LocalDateTime.now());
        s.setPeriodEnd(r.getPlan() == Plan.FREE ? null : LocalDateTime.now().plusMonths(r.getMonths()));
        s = subscriptionRepository.save(s);
        u.setPlan(r.getPlan());
        userRepository.save(u);
        auditLogService.record(securityUtils.getCurrentUser().getEmail(), "GRANT_PLAN", "USER", u.getId().toString(), r.getPlan() + " for " + r.getMonths() + " month(s)");
        return ResponseEntity.ok(ApiResponse.success("Plan granted successfully", s));
    }
}
