package com.shadowtools.features.catalog.masterdata.dto.filter;

import com.shadowtools.shared.constants.CategoryConstants;
import com.shadowtools.shared.dto.LocaleQuery;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import lombok.Data;
import lombok.EqualsAndHashCode;

/** GET /public/tools/popular and /recent query. */
@EqualsAndHashCode(callSuper = true)
@Data
public class TopToolsQuery extends LocaleQuery {

    @Min(CategoryConstants.MIN_HIGHLIGHTED_TOOLS)
    @Max(CategoryConstants.MAX_HIGHLIGHTED_TOOLS)
    private int limit = CategoryConstants.DEFAULT_HIGHLIGHTED_TOOLS;
}
