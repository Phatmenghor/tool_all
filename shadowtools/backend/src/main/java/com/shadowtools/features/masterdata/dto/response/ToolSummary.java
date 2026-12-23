package com.shadowtools.features.masterdata.dto.response;

import com.fasterxml.jackson.annotation.JsonInclude;
import com.shadowtools.enums.ToolStatus;
import java.time.LocalDateTime;
import java.util.UUID;
import lombok.Builder;
import lombok.Value;
import lombok.extern.jackson.Jacksonized;

/** Tool metadata returned in listings. */
@JsonInclude(JsonInclude.Include.NON_NULL)
@Value
@Builder
@Jacksonized
public class ToolSummary {

    UUID id;
    String code;
    String name;
    String slug;
    String categorySlug;
    String categoryName;
    String categoryIcon;
    String subcategorySlug;
    String subcategoryName;
    String groupSlug;
    String groupName;
    /** Primary node path, e.g. developer-tools/nginx-tools/configuration. */
    String path;
    String shortDescription;
    String strategy;
    String engineCode;
    ToolStatus status;
    boolean usable;
    boolean featured;
    boolean popular;
    boolean newFlag;
    int sortOrder;
    /** True only in node listings, when the tool is there through a link. */
    Boolean linked;
    LocalDateTime createdAt;
    LocalDateTime updatedAt;
    String createdBy;
    String updatedBy;

    public boolean getUsable() {
        return usable;
    }
}
