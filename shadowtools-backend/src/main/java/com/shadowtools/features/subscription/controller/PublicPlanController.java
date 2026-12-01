package com.shadowtools.features.subscription.controller;

import com.shadowtools.features.subscription.service.PlanLimitService;
import com.shadowtools.security.SecurityUtils;
import com.shadowtools.shared.dto.ApiResponse;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/v1/public/plans")
@RequiredArgsConstructor
public class PublicPlanController {
    private final PlanLimitService planLimitService;
    private final SecurityUtils securityUtils;

    /** Limits of the plan that applies to the caller (signed-in user, or an anonymous visitor on the free plan). */
    @GetMapping("/me")
    public ResponseEntity<ApiResponse<PlanLimitService.Limits>> mine() {
        return ResponseEntity.ok(ApiResponse.success("Plan limits retrieved successfully", planLimitService.limits(securityUtils.getCurrentUserOptional())));
    }
}
