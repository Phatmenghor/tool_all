package com.shadowtools.features.auth.dto;

import com.shadowtools.shared.dto.BaseFilterRequest;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;
import lombok.Data;
import lombok.EqualsAndHashCode;
import lombok.Value;

import java.time.LocalDateTime;
import java.util.UUID;

/** Request and response types for role management. */
public final class RoleDtos {
    private RoleDtos() {}

    // ── Requests ──

    /**
     * Create and update body. The code is required on create and ignored on update (codes are
     * immutable).
     */
    @Data
    public static class RoleRequest {
        @Pattern(
                regexp = "^[A-Za-z][A-Za-z0-9_]{1,49}$",
                message = "Code: letters, digits, underscore (2-50)")
        private String code;

        @NotBlank(message = "Name is required")
        @Size(max = 100)
        private String name;

        @Size(max = 500)
        private String description;
    }

    // ── Filters (list / search / query) ──

    /** Filters and pagination for the role directory. */
    @EqualsAndHashCode(callSuper = true)
    @Data
    public static class RoleFilterRequest extends BaseFilterRequest {}

    // ── Responses ──

    /** Role identity, display details and permissions returned by the API. */
    @Value
    public static class RoleResponse {
        UUID id;
        String code;
        String name;
        String description;
        long userCount;
        LocalDateTime createdAt;
        LocalDateTime updatedAt;
        String createdBy;
        String updatedBy;
    }
}
