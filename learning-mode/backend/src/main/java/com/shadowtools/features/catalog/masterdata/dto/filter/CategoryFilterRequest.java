package com.shadowtools.features.catalog.masterdata.dto.filter;

import com.shadowtools.enums.CategoryStatus;
import com.shadowtools.shared.dto.BaseFilterRequest;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.Size;
import java.util.List;
import java.util.UUID;
import lombok.Data;
import lombok.EqualsAndHashCode;

/** Filters and pagination for admin node listings. */
@EqualsAndHashCode(callSuper = true)
@Data
public class CategoryFilterRequest extends BaseFilterRequest {

    private CategoryStatus status;

    @Min(0)
    @Max(1)
    private Integer level;

    private UUID parentId;

    /** Any of these parents (several categories at once); empty or missing means no filter. */
    @Size(max = 100)
    private List<UUID> parentIds;

    /** Lowest level to list; 1 gives every subcategory. */
    @Min(0)
    @Max(1)
    private Integer minLevel;
}
