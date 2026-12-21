package com.movie.features.masterdata.service.impl;

import static com.movie.features.middleware.media.constant.MediaHttp.MAX_IMAGE_PATH_LENGTH;

import com.movie.exception.ApiException;
import com.movie.features.masterdata.dto.filter.CatalogFilter;
import com.movie.features.masterdata.dto.request.CategoryRequest;
import com.movie.features.masterdata.dto.response.CategoryResponse;
import com.movie.features.masterdata.mapper.CatalogMapper;
import com.movie.features.masterdata.models.Category;
import com.movie.features.masterdata.repository.CategoryRepository;
import com.movie.features.masterdata.service.CategoryService;
import com.movie.features.masterdata.specification.CatalogSpecification;
import com.movie.features.middleware.media.service.MediaReferences;
import com.movie.shared.dto.PageCriteria;
import com.movie.shared.dto.PaginationResponse;
import com.movie.shared.mapper.PaginationMapper;
import com.movie.shared.pagination.PaginationUtils;

import lombok.RequiredArgsConstructor;

import org.springframework.data.domain.Sort;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/** Catalog reads and writes for {@link Category}. */
@Service
@RequiredArgsConstructor
@Transactional(readOnly = true)
public class CategoryServiceImpl implements CategoryService {
    private final CategoryRepository repository;
    private final CatalogMapper mapper;
    private final PaginationMapper pagination;
    private final MediaReferences media;

    @Override
    public PaginationResponse<CategoryResponse> search(CatalogFilter filter) {
        return pagination.toPaginationResponse(
                repository
                        .findAll(
                                CatalogSpecification.<Category>namedEntries(filter),
                                PaginationUtils.createPageable(filter))
                        .map(mapper::category));
    }

    @Override
    public PaginationResponse<CategoryResponse> published(PageCriteria filter) {
        return pagination.toPaginationResponse(
                repository
                        .findAll(
                                CatalogSpecification.<Category>publishedNamedEntries(filter),
                                PaginationUtils.createPageable(
                                        filter, Sort.by("sortOrder", "name", "categoryId")))
                        .map(mapper::category));
    }

    @Override
    public CategoryResponse get(long categoryId) {
        return mapper.category(require(categoryId));
    }

    @Transactional
    @Override
    public CategoryResponse create(CategoryRequest request) {
        return save(new Category(), request);
    }

    @Transactional
    @Override
    public CategoryResponse update(long categoryId, CategoryRequest request) {
        return save(require(categoryId), request);
    }

    @Transactional
    @Override
    public CategoryResponse delete(long categoryId) {
        var entry = require(categoryId);
        media.deleteReplacedPath(entry.getImageUrl(), null);
        entry.softDelete();
        return mapper.category(repository.saveAndFlush(entry));
    }

    @Override
    public Category association(Long categoryId, Category current) {
        if (categoryId == null) return null;
        if (current != null && categoryId.equals(current.getCategoryId())) return current;
        return repository
                .findByCategoryIdAndIsDeletedFalse(categoryId)
                .orElseThrow(() -> ApiException.badRequest("Category does not exist"));
    }

    private Category require(long categoryId) {
        return repository
                .findByCategoryIdAndIsDeletedFalse(categoryId)
                .orElseThrow(() -> ApiException.notFound("Record not found"));
    }

    private CategoryResponse save(Category entry, CategoryRequest request) {
        if (request.getImage_url() != null) {
            String image = media.asset(request.getImage_url());
            if (image != null && image.length() > MAX_IMAGE_PATH_LENGTH) {
                throw ApiException.badRequest(
                        "Image URL exceeds " + MAX_IMAGE_PATH_LENGTH + " characters");
            }
            media.deleteReplacedPath(entry.getImageUrl(), image);
            entry.setImageUrl(image);
        }
        mapper.updateCategory(request, entry);
        return mapper.category(repository.saveAndFlush(entry));
    }
}
