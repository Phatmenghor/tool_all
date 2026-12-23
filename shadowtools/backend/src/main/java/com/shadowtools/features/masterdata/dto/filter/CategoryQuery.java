package com.shadowtools.features.masterdata.dto.filter;

import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;
import lombok.Data;

/** Body of POST /public/categories/list (every field optional). */
@Data
public class CategoryQuery {

    @Size(max = 60)
    private String search;

    @Min(0)
    @Max(2)
    private Integer level;

    @Size(max = 80)
    @Pattern(regexp = "^[a-z0-9-]*$", message = "Invalid slug")
    private String parentSlug;

    private Boolean featured;
}
