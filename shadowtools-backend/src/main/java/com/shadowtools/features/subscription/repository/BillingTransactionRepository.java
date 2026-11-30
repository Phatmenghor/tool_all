package com.shadowtools.features.subscription.repository;

import com.shadowtools.features.subscription.models.BillingTransaction;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

@Repository
public interface BillingTransactionRepository extends JpaRepository<BillingTransaction, java.util.UUID> {
    org.springframework.data.domain.Page<BillingTransaction> findByUserIdAndIsDeletedFalse(java.util.UUID userId, org.springframework.data.domain.Pageable pageable);
}
