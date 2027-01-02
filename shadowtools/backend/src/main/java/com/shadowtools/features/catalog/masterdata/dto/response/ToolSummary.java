package com.shadowtools.features.catalog.masterdata.dto.response;

import com.fasterxml.jackson.annotation.JsonInclude;
import com.shadowtools.enums.ToolStatus;
import com.shadowtools.enums.ToolTestStatus;
import java.time.LocalDateTime;
import java.util.UUID;
import lombok.Builder;
import lombok.Value;
import lombok.extern.jackson.Jacksonized;

/** Tool metadata returned in listings. */
@JsonInclude(JsonInclude.Include.NON_NULL)
@Value
@Builder(toBuilder = true)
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
    /** Admin list only; null (omitted) everywhere else. */
    ToolTestStatus testStatus;

    public boolean getUsable() {
        return usable;
    }
}
