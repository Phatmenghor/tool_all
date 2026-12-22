package com.shadowtools.features.masterdata.dto.filter;

import com.shadowtools.shared.dto.LocaleQuery;
import jakarta.validation.constraints.Size;
import lombok.Data;
import lombok.EqualsAndHashCode;

/** GET /public/categories query. */
@EqualsAndHashCode(callSuper = true)
@Data
public class CategoryQuery extends LocaleQuery {

    @Size(max = 60)
    private String search;
}
