package com.movie.features.masterdata.service;

import com.movie.features.masterdata.dto.filter.CatalogFilter;
import com.movie.features.masterdata.dto.request.CategoryRequest;
import com.movie.features.masterdata.dto.response.CategoryResponse;
import com.movie.features.masterdata.models.Category;
import com.movie.shared.dto.PageCriteria;
import com.movie.shared.dto.PaginationResponse;

public interface CategoryService {
    PaginationResponse<CategoryResponse> search(CatalogFilter filter);

    PaginationResponse<CategoryResponse> published(PageCriteria filter);

    CategoryResponse get(long categoryId);

    CategoryResponse create(CategoryRequest request);

    CategoryResponse update(long categoryId, CategoryRequest request);

    CategoryResponse delete(long categoryId);

    Category association(Long categoryId, Category current);
}
