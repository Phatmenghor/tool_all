package com.resourcestorage.features.projectkey.dto.request;

import com.resourcestorage.shared.constant.Limits;
import com.resourcestorage.shared.constant.Patterns;

import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;

import lombok.Value;

@Value
public class ProjectKeyUpdateRequest {
    @Pattern(regexp = Patterns.NOT_BLANK, message = "must not be blank")
    @Size(max = Limits.PROJECT_NAME_MAX)
    String name;

    @Pattern(regexp = Patterns.PROJECT_STATUS, message = "must be ACTIVE or INACTIVE")
    String status;

    Boolean regenerateKey;
}
