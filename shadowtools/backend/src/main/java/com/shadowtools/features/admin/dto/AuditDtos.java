package com.shadowtools.features.admin.dto;

import jakarta.validation.constraints.Size;
import jakarta.validation.constraints.Pattern;
import com.shadowtools.shared.dto.BaseFilterRequest;
import lombok.Data;
import lombok.EqualsAndHashCode;
import lombok.Value;

import java.time.LocalDateTime;
import java.util.UUID;

/** Request and response types for querying audit events. */
public final class AuditDtos {
    private AuditDtos() {}

    // ── Filters (list / search / query) ──

    /** Filters and pagination for the audit trail. */
    @EqualsAndHashCode(callSuper = true)
    @Data
    public static class AuditLogFilterRequest extends BaseFilterRequest {
        @Size(max = 40)
        @Pattern(regexp = "^[A-Za-z_]*$", message = "Invalid code")
        private String action;

        @Size(max = 40)
        @Pattern(regexp = "^[A-Za-z_]*$", message = "Invalid code")
        private String entityType;
    }

    // ── Responses ──

    /** Actor, target and details of an audit event. */
    @Value
    public static class AuditLogResponse {
        UUID id;
        String actorEmail;
        String action;
        String entityType;
        String entityId;
        String details;
        LocalDateTime createdAt;
    }
}
