package com.shadowtools.features.subscription.models;

import com.shadowtools.enums.billing.TransactionStatus;
import com.shadowtools.shared.domain.BaseUUIDEntity;
import jakarta.persistence.*;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

import java.util.UUID;

@Entity
@Table(name = "billing_transactions", indexes = @Index(name = "idx_billing_user", columnList = "user_id, created_at"))
@Getter @Setter @NoArgsConstructor
public class BillingTransaction extends BaseUUIDEntity {
    @Column(name = "user_id", nullable = false) private UUID userId;
    @Column(name = "subscription_id") private UUID subscriptionId;
    @Column(name = "amount_cents", nullable = false) private Integer amountCents;
    @Column(name = "currency", nullable = false, length = 3) private String currency;
    @Enumerated(EnumType.STRING) @Column(name = "status", nullable = false, length = 20) private TransactionStatus status;
    @Column(name = "provider", nullable = false, length = 30) private String provider;
    @Column(name = "provider_ref", length = 120) private String providerRef;
    @Column(name = "description", length = 255) private String description;
}
