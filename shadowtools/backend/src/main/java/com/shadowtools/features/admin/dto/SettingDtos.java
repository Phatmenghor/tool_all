package com.shadowtools.features.admin.dto;

import com.shadowtools.shared.dto.BaseFilterRequest;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;
import lombok.Data;
import lombok.EqualsAndHashCode;

import java.time.LocalDateTime;
import java.util.UUID;

public final class SettingDtos {
    private SettingDtos() {}

    public static final String KEY_PATTERN = "^[a-z0-9._-]+$";

    // ── Requests ──

    @Data
    public static class SettingCreateRequest {
        @NotBlank @Size(max = 100) @Pattern(regexp = KEY_PATTERN, message = "Key: lowercase letters, digits, dot, dash, underscore")
        private String key;
        @Size(max = 2000, message = "Value is too long") private String value;
        @Size(max = 255, message = "Description is too long") private String description;
    }

    @Data
    public static class SettingUpdateRequest {
        @Size(max = 2000, message = "Value is too long") private String value;
        @Size(max = 255, message = "Description is too long") private String description;
    }

    // ── Filters (list / search / query) ──

    @EqualsAndHashCode(callSuper = true)
    @Data
    public static class SettingFilterRequest extends BaseFilterRequest {}

    // ── Responses ──

    public record SettingResponse(UUID id, String key, String value, String description,
                                  LocalDateTime createdAt, LocalDateTime updatedAt, String createdBy, String updatedBy) {}
}
