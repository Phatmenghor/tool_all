package com.shadowtools.features.masterdata.dto.request;

import jakarta.validation.constraints.NotNull;
import java.util.UUID;
import lombok.Data;

/** Sets the primary placement of a tool. */
@Data
public class ToolMoveRequest {

    @NotNull private UUID toolId;

    @NotNull private UUID subcategoryId;

    /** A group of that subcategory; absent clears the group. */
    private UUID groupId;
}
