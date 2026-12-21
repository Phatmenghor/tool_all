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
                                        filter, Sort.by("sortOrder", "name", "movieTypeId")))
                        .map(mapper::movieType));
    }

    @Override
    public MovieTypeResponse get(long movieTypeId) {
        return mapper.movieType(require(movieTypeId));
    }

    @Transactional
    @Override
    public MovieTypeResponse create(MovieTypeRequest request) {
        return save(new MovieType(), request);
    }

    @Transactional
    @Override
    public MovieTypeResponse update(long movieTypeId, MovieTypeRequest request) {
        return save(require(movieTypeId), request);
    }

    @Transactional
    @Override
    public MovieTypeResponse delete(long movieTypeId) {
        var entry = require(movieTypeId);
        entry.softDelete();
        return mapper.movieType(repository.saveAndFlush(entry));
    }

    @Override
    public MovieType association(Long movieTypeId, MovieType current) {
        if (movieTypeId == null) return null;
        if (current != null && movieTypeId.equals(current.getMovieTypeId())) return current;
        return repository
                .findByMovieTypeIdAndIsDeletedFalse(movieTypeId)
                .orElseThrow(() -> ApiException.badRequest("Movie type does not exist"));
    }

    private MovieType require(long movieTypeId) {
        return repository
                .findByMovieTypeIdAndIsDeletedFalse(movieTypeId)
                .orElseThrow(() -> ApiException.notFound("Record not found"));
    }

    private MovieTypeResponse save(MovieType entry, MovieTypeRequest request) {
        mapper.updateMovieType(request, entry);
        return mapper.movieType(repository.saveAndFlush(entry));
    }
}
