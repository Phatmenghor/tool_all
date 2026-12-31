package com.shadowtools.features.catalog.masterdata.dto.response;

import com.shadowtools.shared.dto.PaginationResponse;
import java.util.List;
import lombok.Builder;
import lombok.Value;

/** Everything a category or subcategory page needs. */
@Value
@Builder
public class CategoryNodeResponse {

    CategorySummary node;
    List<CategoryCrumb> breadcrumbs;
    List<CategorySummary> children;
    PaginationResponse<ToolSummary> tools;
    List<ToolSummary> featuredTools;
    List<ToolSummary> popularTools;
    List<CategorySummary> relatedNodes;
}
