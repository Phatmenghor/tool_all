package com.shadowtools.features.subscription.models;

import com.shadowtools.enums.billing.SubscriptionStatus;
import com.shadowtools.shared.domain.BaseUUIDEntity;
import jakarta.persistence.*;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

import java.time.LocalDateTime;
import java.util.UUID;

@Entity
@Table(name = "subscriptions", indexes = @Index(name = "idx_subscriptions_user", columnList = "user_id, status"))
@Getter @Setter @NoArgsConstructor
public class Subscription extends BaseUUIDEntity {
    @Column(name = "user_id", nullable = false) private UUID userId;
    @Column(name = "plan_code", nullable = false, length = 20) private String planCode;
    @Enumerated(EnumType.STRING) @Column(name = "status", nullable = false, length = 20) private SubscriptionStatus status = SubscriptionStatus.ACTIVE;
    /** MANUAL (admin granted) until a real payment provider is integrated and tested. */
    @Column(name = "provider", nullable = false, length = 30) private String provider = "MANUAL";
    @Column(name = "provider_ref", length = 120) private String providerRef;
    @Column(name = "period_start") private LocalDateTime periodStart;
    @Column(name = "period_end") private LocalDateTime periodEnd;
    @Column(name = "cancel_at_period_end", nullable = false) private Boolean cancelAtPeriodEnd = false;
}
