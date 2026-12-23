package com.shadowtools.features.masterdata.dto.request;

import jakarta.validation.constraints.NotEmpty;
import java.util.List;
import java.util.UUID;
import lombok.Data;

/** The new order of the children of one parent (or of all categories). */
@Data
public class CategoryReorderRequest {

    /** Parent node; absent for the top-level categories. */
    private UUID parentId;

    @NotEmpty private List<UUID> ids;
}
