package com.shadowtools.features.masterdata.dto.filter;

import com.shadowtools.enums.CategoryStatus;
import com.shadowtools.shared.dto.BaseFilterRequest;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import java.util.UUID;
import lombok.Data;
import lombok.EqualsAndHashCode;

/** Filters and pagination for admin node listings. */
@EqualsAndHashCode(callSuper = true)
@Data
public class CategoryFilterRequest extends BaseFilterRequest {

    private CategoryStatus status;

    @Min(0)
    @Max(2)
    private Integer level;

    private UUID parentId;

    /** Lowest level to list; 1 gives every subcategory and group. */
    @Min(0)
    @Max(2)
    private Integer minLevel;
}
