package com.shadowtools.features.catalog.masterdata.dto;

import com.shadowtools.enums.CategoryStatus;
import com.shadowtools.enums.ToolStatus;
import java.util.UUID;

/** The columns category counting needs from one active tool, so thousands of entities are not loaded. */
public record ToolCountRow(
        UUID id,
        UUID categoryId,
        UUID subcategoryId,
        CategoryStatus categoryStatus,
        CategoryStatus subcategoryStatus,
        Boolean enabled,
        Boolean published,
        Boolean archived,
        ToolStatus status,
        String strategy,
        String engineCode,
        String slug,
        UUID presetId,
        String presetStrategy,
        String presetEngineCode,
        String presetSlug) {}
