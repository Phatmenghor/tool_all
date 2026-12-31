package com.shadowtools.features.catalog.masterdata.dto.response;

import com.fasterxml.jackson.databind.JsonNode;
import java.util.List;
import lombok.Value;

/** Full tool metadata, options and related tools. */
@Value
public class ToolDetail {

    ToolSummary tool;
    JsonNode definition;
    String limitations;
    String seoTitle;
    String seoDescription;
    String keywords;
    String canonicalUrl;
    String version;
    String presetOfSlug;
    JsonNode presetOptions;
    List<ToolSummary> related;
    /** Trail to the tool's primary node. */
    List<CategoryCrumb> breadcrumbs;
    /** Extra nodes the tool is linked into. */
    List<CategorySummary> links;
}
