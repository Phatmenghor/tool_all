package com.shadowtools.features.masterdata.dto.response;

import com.fasterxml.jackson.annotation.JsonInclude;
import com.shadowtools.enums.CategoryStatus;
import java.time.LocalDateTime;
import java.util.UUID;
import lombok.Value;

/** Audit fields are only filled for admin responses (they are omitted from public JSON). */
@JsonInclude(JsonInclude.Include.NON_NULL)
@Value
public class CategorySummary {

    UUID id;
    String code;
    String name;
    String slug;
    String icon;
    String description;
    CategoryStatus status;
    int plannedTools;
    int implementedTools;
    String seoTitle;
    String seoDescription;
    String introContent;
    LocalDateTime createdAt;
    LocalDateTime updatedAt;
    String createdBy;
    String updatedBy;
}
