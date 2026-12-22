package com.shadowtools.features.masterdata.dto.filter;

import com.shadowtools.enums.CategoryStatus;
import com.shadowtools.shared.dto.BaseFilterRequest;
import lombok.Data;
import lombok.EqualsAndHashCode;

/** Filters and pagination for category listings. */
@EqualsAndHashCode(callSuper = true)
@Data
public class CategoryFilterRequest extends BaseFilterRequest {

    private CategoryStatus status;
}
