package com.shadowtools.features.subscription.controller;

import com.shadowtools.features.subscription.models.SubscriptionPlan;
import com.shadowtools.features.subscription.repository.SubscriptionPlanRepository;
import com.shadowtools.shared.dto.ApiResponse;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.util.List;

@RestController
@RequestMapping("/api/v1/public/plans")
@RequiredArgsConstructor
public class PublicPlanController {
    private final SubscriptionPlanRepository planRepository;

    @GetMapping
    public ResponseEntity<ApiResponse<List<SubscriptionPlan>>> plans() {
        return ResponseEntity.ok(ApiResponse.success("Plans retrieved successfully", planRepository.findByIsDeletedFalseOrderBySortOrderAsc()));
    }
}
