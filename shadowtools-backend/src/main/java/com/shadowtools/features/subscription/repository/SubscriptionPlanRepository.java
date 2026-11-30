package com.shadowtools.features.subscription.repository;

import com.shadowtools.features.subscription.models.SubscriptionPlan;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

@Repository
public interface SubscriptionPlanRepository extends JpaRepository<SubscriptionPlan, java.util.UUID> {
    java.util.Optional<SubscriptionPlan> findByCode(String code);
    java.util.List<SubscriptionPlan> findByIsDeletedFalseOrderBySortOrderAsc();
}
