package com.shadowtools.features.engagement.usage.models;

import com.shadowtools.enums.UsageSource;
import com.shadowtools.features.identity.auth.models.User;
import com.shadowtools.features.catalog.masterdata.models.ToolDefinition;
import com.shadowtools.shared.domain.BaseUUIDEntity;
import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.FetchType;
import jakarta.persistence.Index;
import jakarta.persistence.JoinColumn;
import jakarta.persistence.ManyToOne;
import jakarta.persistence.Table;
import jakarta.persistence.UniqueConstraint;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

import java.time.LocalDateTime;

/**
 * One intentional tool opening. Holds who (user or a salted guest hash, plus the client address),
 * what (tool) and when; never an input, an uploaded file or a result.
 */
@Entity
@Table(
        name = "tool_usage_logs",
        uniqueConstraints = @UniqueConstraint(name = "uk_usage_open_id", columnNames = "open_id"),
        indexes = {
            @Index(name = "idx_usage_tool_time", columnList = "tool_id, occurred_at"),
            @Index(name = "idx_usage_user_time", columnList = "user_id, occurred_at"),
            @Index(name = "idx_usage_time", columnList = "occurred_at")
        })
@Getter
@Setter
@NoArgsConstructor
public class ToolUsageLog extends BaseUUIDEntity {

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "tool_id", nullable = false)
    private ToolDefinition tool;

    /** Tool slug when it was opened (kept readable in exports even if the tool is renamed). */
    @Column(name = "tool_slug", nullable = false, length = 100)
    private String toolSlug;

    /** Signed-in visitor, empty for a guest. */
    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "user_id")
    private User user;

    /** Salted hash that tells guests apart. Empty for signed-in users. */
    @Column(name = "guest_key", length = 64)
    private String guestKey;

    /** Address the opening came from; administrators only. Empty for rows made by hand. */
    @Column(name = "client_ip", length = 45)
    private String clientIp;

    @Enumerated(EnumType.STRING)
    @Column(name = "source", nullable = false, length = 20)
    private UsageSource source = UsageSource.DIRECT;

    /** Id the browser made for this one opening; a retry sends the same id and is stored once. */
    @Column(name = "open_id", nullable = false, length = 64)
    private String openId;

    @Column(name = "occurred_at", nullable = false)
    private LocalDateTime occurredAt;

    /** Staff previews and test rows: kept for the admin, left out of every public statistic. */
    @Column(name = "is_test", nullable = false)
    private Boolean testRecord = false;
}
