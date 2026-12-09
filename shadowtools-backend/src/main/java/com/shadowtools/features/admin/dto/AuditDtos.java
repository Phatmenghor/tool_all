package com.shadowtools.features.admin.dto;

import jakarta.validation.constraints.Size;
import jakarta.validation.constraints.Pattern;
import com.shadowtools.shared.dto.BaseFilterRequest;
import lombok.Data;
import lombok.EqualsAndHashCode;

import java.time.LocalDateTime;
import java.util.UUID;

public final class AuditDtos {
    private AuditDtos() {}

    // ── Filters (list / search / query) ──

    @EqualsAndHashCode(callSuper = true)
    @Data
    public static class AuditLogFilterRequest extends BaseFilterRequest {
        @Size(max = 40) @Pattern(regexp = "^[A-Za-z_]*$", message = "Invalid code") private String action;
        @Size(max = 40) @Pattern(regexp = "^[A-Za-z_]*$", message = "Invalid code") private String entityType;
    }

    // ── Responses ──

    public record AuditLogResponse(
            UUID id,
            String actorEmail,
            String action,
            String entityType,
            String entityId,
            String details,
            LocalDateTime createdAt
    ) {}
}
