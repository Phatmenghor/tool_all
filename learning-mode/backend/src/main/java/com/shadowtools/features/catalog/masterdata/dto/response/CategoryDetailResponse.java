package com.shadowtools.features.catalog.masterdata.dto.response;

import java.util.Map;
import lombok.Value;

/** Admin detail of a node with its editable texts per locale. */
@Value
public class CategoryDetailResponse {
    CategorySummary category;
    Map<String, CategoryTranslationDto> translations;
}
