package com.resourcestorage.features.projectkey.dto.request;

import com.resourcestorage.shared.constant.Limits;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

import lombok.Value;

@Value
public class ProjectKeyRequest {
    @NotBlank
    @Size(max = Limits.PROJECT_NAME_MAX)
    String name;
}
