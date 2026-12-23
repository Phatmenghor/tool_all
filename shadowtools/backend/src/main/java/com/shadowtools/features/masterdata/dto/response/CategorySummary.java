package com.shadowtools.features.masterdata.dto.response;

import com.fasterxml.jackson.annotation.JsonInclude;
import com.shadowtools.enums.CategoryStatus;
import java.time.LocalDateTime;
import java.util.List;
import java.util.UUID;
import lombok.Builder;
import lombok.Value;
import lombok.extern.jackson.Jacksonized;

/**
 * A category, subcategory or group (see {@code level}). Audit fields are only filled for admin
 * responses; {@code children} only in tree responses.
 */
@JsonInclude(JsonInclude.Include.NON_NULL)
@Value
@Builder(toBuilder = true)
@Jacksonized
public class CategorySummary {

    UUID id;
    String code;
    String name;
    String slug;
    /** Slugs from the top category down to this node, joined by "/". */
    String path;
    String icon;
    String description;
    int level;
    UUID parentId;
    String parentSlug;
    CategoryStatus status;
    boolean featured;
    int sortOrder;
    int childCount;
    /** Usable tools whose primary placement is exactly this node. */
    int toolCount;
    /** Active tools in this node's subtree, linked ones included. */
    int plannedTools;
    /** Usable tools in this node's subtree, linked ones included. */
    int implementedTools;
    String seoTitle;
    String seoDescription;
    String introContent;
    List<CategorySummary> children;
    LocalDateTime createdAt;
    LocalDateTime updatedAt;
    String createdBy;
    String updatedBy;
}
