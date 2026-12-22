package com.movie.features.masterdata.service.impl;

import com.movie.exception.ApiException;
import com.movie.features.masterdata.dto.filter.CatalogFilter;
import com.movie.features.masterdata.dto.request.MovieGroupRequest;
import com.movie.features.masterdata.dto.response.MovieGroupResponse;
import com.movie.features.masterdata.mapper.CatalogMapper;
import com.movie.features.masterdata.models.MovieGroup;
import com.movie.features.masterdata.repository.MovieGroupRepository;
import com.movie.features.masterdata.service.MovieGroupService;
import com.movie.features.masterdata.specification.CatalogSpecification;
import com.movie.shared.dto.PageCriteria;
import com.movie.shared.dto.PaginationResponse;
import com.movie.shared.mapper.PaginationMapper;
import com.movie.shared.pagination.PaginationUtils;

import lombok.RequiredArgsConstructor;

import org.springframework.data.domain.Sort;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.UUID;

/** Catalog reads and writes for {@link MovieGroup}. */
@Service
@RequiredArgsConstructor
@Transactional(readOnly = true)
public class MovieGroupServiceImpl implements MovieGroupService {
    private final MovieGroupRepository repository;
    private final CatalogMapper mapper;
    private final PaginationMapper pagination;

    @Override
    public PaginationResponse<MovieGroupResponse> search(CatalogFilter filter) {
        return pagination.toPaginationResponse(
                repository
                        .findAll(
                                CatalogSpecification.<MovieGroup>namedEntries(filter),
                                PaginationUtils.createPageable(filter))
                        .map(mapper::group));
    }

    @Override
    public PaginationResponse<MovieGroupResponse> published(PageCriteria filter) {
        return pagination.toPaginationResponse(
                repository
                        .findAll(
                                CatalogSpecification.<MovieGroup>publishedNamedEntries(filter),
                                PaginationUtils.createPageable(
                                        filter, Sort.by("sortOrder", "name", "id")))
                        .map(mapper::group));
    }

    @Override
    public MovieGroupResponse get(UUID id) {
        return mapper.group(require(id));
    }

    @Transactional
    @Override
    public MovieGroupResponse create(MovieGroupRequest request) {
        return save(new MovieGroup(), request);
    }

    @Transactional
    @Override
    public MovieGroupResponse update(UUID id, MovieGroupRequest request) {
        return save(require(id), request);
    }

    @Transactional
    @Override
    public MovieGroupResponse delete(UUID id) {
        var entry = require(id);
        entry.softDelete();
        return mapper.group(repository.saveAndFlush(entry));
    }

    @Override
    public MovieGroup association(UUID id, MovieGroup current) {
        if (id == null) return null;
        if (current != null && id.equals(current.getId())) return current;
        return repository
                .findByIdAndIsDeletedFalse(id)
                .orElseThrow(() -> ApiException.badRequest("Group does not exist"));
    }

    private MovieGroup require(UUID id) {
        return repository
                .findByIdAndIsDeletedFalse(id)
                .orElseThrow(() -> ApiException.notFound("Record not found"));
    }

    private MovieGroupResponse save(MovieGroup entry, MovieGroupRequest request) {
        mapper.updateGroup(request, entry);
        return mapper.group(repository.saveAndFlush(entry));
    }
}
