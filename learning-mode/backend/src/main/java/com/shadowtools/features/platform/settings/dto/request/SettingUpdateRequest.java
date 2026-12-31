package com.shadowtools.features.platform.settings.dto.request;

import jakarta.validation.constraints.Size;
import lombok.Data;

/** Editable properties of an existing site setting. */
@Data
public class SettingUpdateRequest {

    @Size(max = 2000, message = "Value is too long")
    private String value;

    @Size(max = 255, message = "Description is too long")
    private String description;
}
