package com.shadowtools.features.masterdata.dto.request;

import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotNull;
import java.util.UUID;
import lombok.Data;

/** Re-parents a node together with its subtree. */
@Data
public class CategoryMoveRequest {

    @NotNull private UUID id;

    /** New parent; absent makes the node a top-level category. */
    private UUID newParentId;

    /** 1-based position among the new siblings; default last. */
    @Min(1)
    private Integer position;
}
