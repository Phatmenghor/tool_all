package com.shadowtools.features.subscription.service;

import com.shadowtools.features.subscription.models.SubscriptionPlan;
import com.shadowtools.features.subscription.repository.SubscriptionPlanRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.cache.annotation.Cacheable;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.List;

/** Cached read service for subscription plans. */
@Service
@RequiredArgsConstructor
@Transactional(readOnly = true)
public class PlanCacheService {

    private final SubscriptionPlanRepository planRepository;

    @Cacheable(cacheNames = "plans", sync = true)
    public List<SubscriptionPlan> getPlans() {
        return planRepository.findByIsDeletedFalseOrderBySortOrderAsc();
    }
}
