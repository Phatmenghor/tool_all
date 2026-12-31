package com.shadowtools.features.catalog.masterdata.dto.request;

import jakarta.validation.constraints.NotNull;
import java.util.UUID;
import lombok.Data;

/** Links or unlinks a tool to or from an extra node. */
@Data
public class ToolLinkRequest {

    @NotNull private UUID toolId;

    @NotNull private UUID nodeId;
}
