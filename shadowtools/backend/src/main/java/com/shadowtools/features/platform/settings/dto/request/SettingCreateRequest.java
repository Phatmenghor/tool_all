package com.shadowtools.features.platform.settings.dto.request;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;
import lombok.Data;

/** Setting key, value and metadata for a new entry. */
@Data
public class SettingCreateRequest {

    @NotBlank
    @Size(max = 100)
    @Pattern(
            regexp = "^[a-z0-9._-]+$",
            message = "Key: lowercase letters, digits, dot, dash, underscore")
    private String key;

    @Size(max = 2000, message = "Value is too long")
    private String value;

    @Size(max = 255, message = "Description is too long")
    private String description;
}
