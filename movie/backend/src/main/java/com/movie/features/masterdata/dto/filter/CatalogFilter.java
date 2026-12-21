package com.movie.features.masterdata.dto.filter;

import com.movie.shared.dto.PageFilter;

import lombok.EqualsAndHashCode;

/** Search and paging for categories, movie types and groups (ordered by createdAt). */
@EqualsAndHashCode(callSuper = true)
public class CatalogFilter extends PageFilter {}
