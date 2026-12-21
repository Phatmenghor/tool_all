package com.movie.features.masterdata.dto.filter;

import com.movie.shared.dto.PageFilter;

import jakarta.validation.constraints.Pattern;

import lombok.Data;
import lombok.EqualsAndHashCode;

/** Search, paging and sorting for categories, movie types and groups; {@code km} sorts by Khmer. */
@Data
@EqualsAndHashCode(callSuper = true)
public class CatalogFilter extends PageFilter {
    @Pattern(regexp = "en|km")
    private String locale = "en";
}
