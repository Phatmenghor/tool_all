package com.shadowtools.features.catalog.masterdata.dto.request;

import jakarta.validation.constraints.NotNull;
import java.util.UUID;
import lombok.Data;

/** Sets the primary placement of a tool. */
@Data
public class ToolMoveRequest {

    @NotNull private UUID toolId;

    @NotNull private UUID subcategoryId;
}
