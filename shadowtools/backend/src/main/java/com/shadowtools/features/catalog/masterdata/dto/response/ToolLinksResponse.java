package com.shadowtools.features.catalog.masterdata.dto.response;

import java.util.List;
import java.util.UUID;

/** The extra nodes a tool is linked into. */
public record ToolLinksResponse(UUID toolId, List<CategorySummary> links) {}
