package com.movie.features.masterdata.service.impl;

import com.movie.exception.ApiException;
import com.movie.features.masterdata.dto.filter.CatalogFilter;
import com.movie.features.masterdata.dto.request.MovieTypeRequest;
import com.movie.features.masterdata.dto.response.MovieTypeResponse;
import com.movie.features.masterdata.mapper.CatalogMapper;
import com.movie.features.masterdata.models.MovieType;
import com.movie.features.masterdata.repository.MovieTypeRepository;
import com.movie.features.masterdata.service.MovieTypeService;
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

/** Catalog reads and writes for {@link MovieType}. */
@Service
@RequiredArgsConstructor
@Transactional(readOnly = true)
public class MovieTypeServiceImpl implements MovieTypeService {
    private final MovieTypeRepository repository;
    private final CatalogMapper mapper;
    private final PaginationMapper pagination;

    @Override
    public PaginationResponse<MovieTypeResponse> search(CatalogFilter filter) {
        return pagination.toPaginationResponse(
                repository
                        .findAll(
                                CatalogSpecification.<MovieType>namedEntries(filter),
                                PaginationUtils.createPageable(filter))
                        .map(mapper::movieType));
    }

    @Override
    public PaginationResponse<MovieTypeResponse> published(PageCriteria filter) {
        return pagination.toPaginationResponse(
                repository
                        .findAll(
                                CatalogSpecification.<MovieType>publishedNamedEntries(filter),
                                PaginationUtils.createPageable(
                                        filter, Sort.by("sortOrder", "name", "id")))
                        .map(mapper::movieType));
    }

    @Override
    public MovieTypeResponse get(UUID id) {
        return mapper.movieType(require(id));
    }

    @Transactional
    @Override
    public MovieTypeResponse create(MovieTypeRequest request) {
        return save(new MovieType(), request);
    }

    @Transactional
    @Override
    public MovieTypeResponse update(UUID id, MovieTypeRequest request) {
        return save(require(id), request);
    }

    @Transactional
    @Override
    public MovieTypeResponse delete(UUID id) {
        var entry = require(id);
        entry.softDelete();
        return mapper.movieType(repository.saveAndFlush(entry));
    }

    @Override
    public MovieType association(UUID id, MovieType current) {
        if (id == null) return null;
        if (current != null && id.equals(current.getId())) return current;
        return repository
                .findByIdAndIsDeletedFalse(id)
                .orElseThrow(() -> ApiException.badRequest("Movie type does not exist"));
    }

    private MovieType require(UUID id) {
        return repository
                .findByIdAndIsDeletedFalse(id)
                .orElseThrow(() -> ApiException.notFound("Record not found"));
    }

    private MovieTypeResponse save(MovieType entry, MovieTypeRequest request) {
        mapper.updateMovieType(request, entry);
        return mapper.movieType(repository.saveAndFlush(entry));
    }
}
