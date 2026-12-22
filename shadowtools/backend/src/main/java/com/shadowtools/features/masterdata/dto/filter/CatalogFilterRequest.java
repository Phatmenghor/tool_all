package com.shadowtools.features.masterdata.dto.filter;

import com.shadowtools.enums.CatalogStatus;
import com.shadowtools.shared.dto.BaseFilterRequest;
import lombok.Data;
import lombok.EqualsAndHashCode;

/** Filters and pagination for catalog listings. */
@EqualsAndHashCode(callSuper = true)
@Data
public class CatalogFilterRequest extends BaseFilterRequest {

    private CatalogStatus status;
}
