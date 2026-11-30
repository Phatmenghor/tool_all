package com.shadowtools.features.subscription.repository;

import com.shadowtools.features.subscription.models.Subscription;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

@Repository
public interface SubscriptionRepository extends JpaRepository<Subscription, java.util.UUID> {
    java.util.List<Subscription> findByUserIdAndIsDeletedFalseOrderByCreatedAtDesc(java.util.UUID userId);
}
