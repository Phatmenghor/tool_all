package com.shadowtools.features.catalog.masterdata.dto;

import java.util.UUID;

/** The two ids category counting needs from one extra placement. */
public record ToolLinkRow(UUID toolId, UUID categoryId) {}
