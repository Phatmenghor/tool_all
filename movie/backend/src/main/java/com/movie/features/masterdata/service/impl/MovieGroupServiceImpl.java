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
                                        filter, Sort.by("sortOrder", "name", "movieGroupId")))
                        .map(mapper::group));
    }

    @Override
    public MovieGroupResponse get(long movieGroupId) {
        return mapper.group(require(movieGroupId));
    }

    @Transactional
    @Override
    public MovieGroupResponse create(MovieGroupRequest request) {
        return save(new MovieGroup(), request);
    }

    @Transactional
    @Override
    public MovieGroupResponse update(long movieGroupId, MovieGroupRequest request) {
        return save(require(movieGroupId), request);
    }

    @Transactional
    @Override
    public MovieGroupResponse delete(long movieGroupId) {
        var entry = require(movieGroupId);
        entry.softDelete();
        return mapper.group(repository.saveAndFlush(entry));
    }

    @Override
    public MovieGroup association(Long movieGroupId, MovieGroup current) {
        if (movieGroupId == null) return null;
        if (current != null && movieGroupId.equals(current.getMovieGroupId())) return current;
        return repository
                .findByMovieGroupIdAndIsDeletedFalse(movieGroupId)
                .orElseThrow(() -> ApiException.badRequest("Group does not exist"));
    }

    private MovieGroup require(long movieGroupId) {
        return repository
                .findByMovieGroupIdAndIsDeletedFalse(movieGroupId)
                .orElseThrow(() -> ApiException.notFound("Record not found"));
    }

    private MovieGroupResponse save(MovieGroup entry, MovieGroupRequest request) {
        mapper.updateGroup(request, entry);
        return mapper.group(repository.saveAndFlush(entry));
    }
}
