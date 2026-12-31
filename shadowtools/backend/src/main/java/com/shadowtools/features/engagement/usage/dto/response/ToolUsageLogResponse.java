package com.shadowtools.features.engagement.usage.dto.response;

import com.shadowtools.enums.UsageSource;
import lombok.Data;

import java.time.LocalDateTime;
import java.util.UUID;

/** One usage record as the admin sees it. */
@Data
public class ToolUsageLogResponse {

    private UUID id;
    private UUID toolId;
    private String toolSlug;
    private String toolName;
    private String categorySlug;
    private UUID userId;
    private String userEmail;
    private String userName;
    private boolean guest;
    /** First characters of the guest hash, enough to tell guests apart. */
    private String guestKey;
    /** Returned by the admin endpoints only. */
    private String clientIp;
    private UsageSource source;
    private String openId;
    private LocalDateTime occurredAt;
    private boolean test;
    private LocalDateTime createdAt;
    private LocalDateTime updatedAt;
}
