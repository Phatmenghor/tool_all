package com.shadowtools.features.masterdata.dto.response;

import com.fasterxml.jackson.annotation.JsonInclude;
import com.shadowtools.enums.ToolStatus;
import java.time.LocalDateTime;
import java.util.UUID;
import lombok.Value;

/** Tool metadata returned in listings. */
@JsonInclude(JsonInclude.Include.NON_NULL)
@Value
public class ToolSummary {

    UUID id;
    String code;
    String name;
    String slug;
    String categorySlug;
    String categoryName;
    String categoryIcon;
    String shortDescription;
    String strategy;
    String engineCode;
    ToolStatus status;
    boolean usable;
    LocalDateTime createdAt;
    LocalDateTime updatedAt;
    String createdBy;
    String updatedBy;

    public boolean getUsable() {
        return usable;
    }
}
