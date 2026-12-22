package com.shadowtools.features.masterdata.dto.filter;

import com.shadowtools.shared.constants.CatalogConstants;
import com.shadowtools.shared.dto.LocaleQuery;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import lombok.Data;
import lombok.EqualsAndHashCode;

/** GET /public/tools/popular and /recent query. */
@EqualsAndHashCode(callSuper = true)
@Data
public class TopToolsQuery extends LocaleQuery {

    @Min(CatalogConstants.MIN_HIGHLIGHTED_TOOLS)
    @Max(CatalogConstants.MAX_HIGHLIGHTED_TOOLS)
    private int limit = CatalogConstants.DEFAULT_HIGHLIGHTED_TOOLS;
}
