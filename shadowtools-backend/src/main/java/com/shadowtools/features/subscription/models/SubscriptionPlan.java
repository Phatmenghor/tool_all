package com.shadowtools.features.subscription.models;

import com.shadowtools.shared.domain.BaseUUIDEntity;
import jakarta.persistence.*;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

@Entity
@Table(name = "subscription_plans", uniqueConstraints = @UniqueConstraint(name = "uk_plan_code", columnNames = "code"))
@Getter @Setter @NoArgsConstructor
public class SubscriptionPlan extends BaseUUIDEntity {
    @Column(name = "code", nullable = false, length = 20) private String code;
    @Column(name = "name", nullable = false, length = 80) private String name;
    @Column(name = "price_cents", nullable = false) private Integer priceCents;
    @Column(name = "currency", nullable = false, length = 3) private String currency = "USD";
    @Column(name = "max_file_mb", nullable = false) private Integer maxFileMb;
    @Column(name = "max_pages", nullable = false) private Integer maxPages;
    @Column(name = "jobs_per_day", nullable = false) private Integer jobsPerDay;
    @Column(name = "ads_enabled", nullable = false) private Boolean adsEnabled;
    @Column(name = "premium_tools", nullable = false) private Boolean premiumTools;
    @Column(name = "batch_enabled", nullable = false) private Boolean batchEnabled;
    @Column(name = "description", length = 500) private String description;
    @Column(name = "sort_order", nullable = false) private Integer sortOrder = 0;
}
