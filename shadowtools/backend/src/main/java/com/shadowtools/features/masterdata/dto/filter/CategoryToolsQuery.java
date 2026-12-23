package com.shadowtools.features.masterdata.dto.filter;

import com.shadowtools.shared.dto.BaseFilterRequest;
import jakarta.validation.constraints.NotNull;
import java.util.UUID;
import lombok.Data;
import lombok.EqualsAndHashCode;

/** Body of POST /admin/categories/tools/list. */
@EqualsAndHashCode(callSuper = true)
@Data
public class CategoryToolsQuery extends BaseFilterRequest {
    @NotNull private UUID nodeId;
}
