package com.movie.features.masterdata.service;

import com.movie.features.masterdata.dto.filter.CatalogFilter;
import com.movie.features.masterdata.dto.request.CategoryRequest;
import com.movie.features.masterdata.dto.response.CategoryResponse;
import com.movie.features.masterdata.models.Category;
import com.movie.shared.dto.PageCriteria;
import com.movie.shared.dto.PaginationResponse;

import java.util.UUID;

public interface CategoryService {
    PaginationResponse<CategoryResponse> search(CatalogFilter filter);

    PaginationResponse<CategoryResponse> published(PageCriteria filter);

    CategoryResponse get(UUID id);

    CategoryResponse create(CategoryRequest request);

    CategoryResponse update(UUID id, CategoryRequest request);

    CategoryResponse delete(UUID id);

    Category association(UUID id, Category current);
}
