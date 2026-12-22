package com.shadowtools.features.masterdata.dto.response;

import java.util.UUID;
import lombok.Value;

/** A sub-group of a category (GET /public/categories/{slug}/groups). */
@Value
public class GroupResponse {

    UUID id;
    String code;
    String name;
    String slug;
    String icon;
    String description;
    int sortOrder;
    String status;
    int plannedTools;
}
