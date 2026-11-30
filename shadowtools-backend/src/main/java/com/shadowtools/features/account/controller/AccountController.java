package com.shadowtools.features.account.controller;

import com.shadowtools.exception.BusinessException;
import com.shadowtools.features.account.models.FavoriteTool;
import com.shadowtools.features.account.repository.FavoriteToolRepository;
import com.shadowtools.features.catalog.dto.CatalogDtos.ToolSummary;
import com.shadowtools.features.catalog.models.ToolDefinition;
import com.shadowtools.features.catalog.repository.ToolDefinitionRepository;
import com.shadowtools.features.jobs.dto.JobDtos.JobFilterRequest;
import com.shadowtools.features.jobs.dto.JobDtos.JobResponse;
import com.shadowtools.features.jobs.service.JobService;
import com.shadowtools.features.jobs.service.WorkerClient;
import com.shadowtools.features.subscription.models.BillingTransaction;
import com.shadowtools.features.subscription.models.Subscription;
import com.shadowtools.features.subscription.models.SubscriptionPlan;
import com.shadowtools.features.subscription.repository.BillingTransactionRepository;
import com.shadowtools.features.subscription.repository.SubscriptionPlanRepository;
import com.shadowtools.features.subscription.repository.SubscriptionRepository;
import com.shadowtools.enums.user.Plan;
import com.shadowtools.security.SecurityUtils;
import com.shadowtools.shared.dto.ApiResponse;
import com.shadowtools.shared.dto.BaseFilterRequest;
import com.shadowtools.shared.dto.PaginationResponse;
import com.shadowtools.shared.mapper.PaginationMapper;
import com.shadowtools.shared.pagination.PaginationUtils;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotNull;
import lombok.Data;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.validation.annotation.Validated;
import org.springframework.web.bind.annotation.*;

import java.util.List;
import java.util.Map;
import java.util.UUID;

/** Signed-in user's own data: saved tools, processing history, subscription and billing history. */
@RestController
@RequestMapping("/api/v1/account")
@RequiredArgsConstructor
@Validated
public class AccountController {

    private final FavoriteToolRepository favoriteRepository;
    private final ToolDefinitionRepository toolRepository;
    private final JobService jobService;
    private final SubscriptionRepository subscriptionRepository;
    private final SubscriptionPlanRepository planRepository;
    private final BillingTransactionRepository billingRepository;
    private final SecurityUtils securityUtils;
    private final PaginationMapper paginationMapper;
    private final WorkerClient workerClient;

    @GetMapping("/favorites")
    @Transactional(readOnly = true)
    public ResponseEntity<ApiResponse<List<ToolSummary>>> favorites() {
        Map<String, Boolean> avail = workerClient.availableTools();
        List<ToolSummary> tools = favoriteRepository.findByUserIdOrderByCreatedAtDesc(securityUtils.getCurrentUser().getId()).stream().map(f -> {
            ToolDefinition t = f.getTool();
            return new ToolSummary(t.getId(), t.getCode(), t.getName(), t.getSlug(), t.getCategory().getSlug(), t.getCategory().getName(), t.getCategory().getIcon(),
                    t.getShortDescription(), t.getTier(), Boolean.TRUE.equals(t.getPremium()), t.getStatus(), t.getStatus().isUsable() && t.getActive() && avail.getOrDefault(t.getSlug(), false),
                    Boolean.TRUE.equals(t.getFeatured()));
        }).toList();
        return ResponseEntity.ok(ApiResponse.success("Favorites retrieved successfully", tools));
    }

    @PutMapping("/favorites/{toolId}")
    @Transactional
    public ResponseEntity<ApiResponse<Void>> addFavorite(@PathVariable UUID toolId) {
        UUID uid = securityUtils.getCurrentUser().getId();
        ToolDefinition tool = toolRepository.findByIdAndIsDeletedFalse(toolId).orElseThrow(() -> BusinessException.notFound("Tool not found"));
        if (!favoriteRepository.existsByUserIdAndToolId(uid, toolId)) {
            FavoriteTool f = new FavoriteTool();
            f.setUserId(uid);
            f.setTool(tool);
            favoriteRepository.save(f);
        }
        return ResponseEntity.ok(ApiResponse.success("Added to favorites"));
    }

    @DeleteMapping("/favorites/{toolId}")
    @Transactional
    public ResponseEntity<ApiResponse<Void>> removeFavorite(@PathVariable UUID toolId) {
        favoriteRepository.findByUserIdAndToolId(securityUtils.getCurrentUser().getId(), toolId).ifPresent(favoriteRepository::delete);
        return ResponseEntity.ok(ApiResponse.success("Removed from favorites"));
    }

    /** Processing history (metadata only: result files are deleted after a short retention window). */
    @PostMapping("/jobs/all")
    public ResponseEntity<ApiResponse<PaginationResponse<JobResponse>>> jobs(@Valid @RequestBody JobFilterRequest filter) {
        return ResponseEntity.ok(ApiResponse.success("Processing history retrieved successfully", jobService.myJobs(filter)));
    }

    public record SubscriptionView(SubscriptionPlan plan, Subscription subscription, boolean paymentsAvailable) {}

    @GetMapping("/subscription")
    public ResponseEntity<ApiResponse<SubscriptionView>> subscription() {
        var user = securityUtils.getCurrentUser();
        SubscriptionPlan plan = planRepository.findByCode(user.getPlan().name()).orElseThrow();
        Subscription active = subscriptionRepository.findByUserIdAndIsDeletedFalseOrderByCreatedAtDesc(user.getId()).stream()
                .filter(s -> s.getStatus() == com.shadowtools.enums.billing.SubscriptionStatus.ACTIVE).findFirst().orElse(null);
        return ResponseEntity.ok(ApiResponse.success("Subscription retrieved successfully", new SubscriptionView(plan, active, false)));
    }

    @Data
    public static class CheckoutRequest {
        @NotNull(message = "Plan is required")
        private Plan plan;
    }

    /** No payment provider is integrated yet, so checkout is honestly unavailable instead of pretending to charge anyone. */
    @PostMapping("/subscription/checkout")
    public ResponseEntity<ApiResponse<Void>> checkout(@Valid @RequestBody CheckoutRequest body) {
        throw BusinessException.of("Online payments are not enabled yet. Contact us to upgrade your plan.", HttpStatus.NOT_IMPLEMENTED, "PAYMENT_PROVIDER_NOT_CONFIGURED");
    }

    @Data
    public static class BillingFilterRequest extends BaseFilterRequest {}

    @PostMapping("/billing/all")
    public ResponseEntity<ApiResponse<PaginationResponse<BillingTransaction>>> billing(@Valid @RequestBody(required = false) BillingFilterRequest paging) {
        int pageNo = paging == null || paging.getPageNo() == null ? 1 : paging.getPageNo();
        int pageSize = paging == null || paging.getPageSize() == null ? 15 : paging.getPageSize();
        var page = billingRepository.findByUserIdAndIsDeletedFalse(securityUtils.getCurrentUser().getId(),
                PaginationUtils.createPageable(pageNo, pageSize, "createdAt", "DESC"));
        return ResponseEntity.ok(ApiResponse.success("Billing history retrieved successfully", paginationMapper.toPaginationResponse(page)));
    }
}
