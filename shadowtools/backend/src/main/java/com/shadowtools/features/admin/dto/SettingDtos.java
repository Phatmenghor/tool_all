package com.shadowtools.features.admin.dto;

import com.shadowtools.shared.dto.BaseFilterRequest;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;
import lombok.Data;
import lombok.EqualsAndHashCode;
import lombok.Value;

import java.time.LocalDateTime;
import java.util.UUID;

/** Request and response types for site settings. */
public final class SettingDtos {

    public static final int MAX_KEY_LENGTH = 100;
    private static final int MAX_VALUE_LENGTH = 2000;
    private static final int MAX_DESCRIPTION_LENGTH = 255;
    private static final String VALUE_TOO_LONG = "Value is too long";
    private static final String DESCRIPTION_TOO_LONG = "Description is too long";

    private SettingDtos() {}

    public static final String KEY_PATTERN = "^[a-z0-9._-]+$";

    // ── Requests ──

    /** Setting key, value and metadata for a new entry. */
    @Data
    public static class SettingCreateRequest {
        @NotBlank
        @Size(max = MAX_KEY_LENGTH)
        @Pattern(
                regexp = KEY_PATTERN,
                message = "Key: lowercase letters, digits, dot, dash, underscore")
        private String key;

        @Size(max = MAX_VALUE_LENGTH, message = VALUE_TOO_LONG)
        private String value;

        @Size(max = MAX_DESCRIPTION_LENGTH, message = DESCRIPTION_TOO_LONG)
        private String description;
    }

    /** Editable properties of an existing site setting. */
    @Data
    public static class SettingUpdateRequest {
        @Size(max = MAX_VALUE_LENGTH, message = VALUE_TOO_LONG)
        private String value;

        @Size(max = MAX_DESCRIPTION_LENGTH, message = DESCRIPTION_TOO_LONG)
        private String description;
    }

    // ── Filters (list / search / query) ──

    /** Filters and pagination for site settings. */
    @EqualsAndHashCode(callSuper = true)
    @Data
    public static class SettingFilterRequest extends BaseFilterRequest {}

    // ── Responses ──

    /** A site setting and its metadata. */
    @Value
    public static class SettingResponse {
        UUID id;
        String key;
        String value;
        String description;
        LocalDateTime createdAt;
        LocalDateTime updatedAt;
        String createdBy;
        String updatedBy;
    }
}
