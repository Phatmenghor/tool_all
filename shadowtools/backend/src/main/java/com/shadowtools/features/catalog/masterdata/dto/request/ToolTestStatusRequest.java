package com.shadowtools.features.catalog.masterdata.dto.request;

import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;

/** PUT /admin/tools/{id}/test-status body. */
public record ToolTestStatusRequest(
        @NotNull @Pattern(regexp = "SUCCESS|PENDING") String status) {}
