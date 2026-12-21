package com.movie.features.masterdata.repository;

import com.movie.config.CatalogProperties;
import com.movie.exception.ApiException;
import com.movie.features.masterdata.dto.filter.MovieFilter;
import com.movie.features.masterdata.dto.filter.PublicMovieFilter;
import com.movie.features.masterdata.dto.response.MovieResponse;
import com.movie.features.masterdata.mapper.CatalogMapper;
import com.movie.features.masterdata.models.Movie;
import com.movie.features.masterdata.specification.CatalogSpecification;
import com.movie.shared.constant.HttpErrorCode;
import com.movie.shared.pagination.PaginationUtils;

import lombok.RequiredArgsConstructor;

import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Sort;
import org.springframework.data.jpa.domain.Specification;
import org.springframework.stereotype.Repository;
import org.springframework.transaction.annotation.Transactional;

import java.util.List;

/** Movie reads for the public site and the admin list, already mapped to responses. */
@Repository
@RequiredArgsConstructor
@Transactional(readOnly = true)
public class CatalogRepository {
    private static final Sort NEWEST = PaginationUtils.sort("DESC");
    private static final Sort TOP_RATED = Sort.by(Sort.Direction.DESC, "rating", "id");

    private final MovieRepository movies;
    private final CatalogMapper mapper;
    private final CatalogProperties properties;

    /** A public page, using the configured default size when omitted. */
    public Page<MovieResponse> movies(PublicMovieFilter query) {
        int pageSize =
                query.getPageSize() == null ? properties.getPublicPageSize() : query.getPageSize();
        return movies.findAll(
                        CatalogSpecification.movies(query),
                        PaginationUtils.createPageable(
                                query.getPageNo(), pageSize, query.getSortDirection()))
                .map(mapper::movie);
    }

    /** Bounded catalog read for a public homepage section. */
    public List<MovieResponse> row(Specification<Movie> filter, int size, boolean topRated) {
        return read(
                CatalogSpecification.<Movie>active().and(filter),
                PageRequest.of(0, size, topRated ? TOP_RATED : NEWEST));
    }

    /** One movie by its numeric catalog id. */
    public MovieResponse findMovie(long id) {
        return mapper.movie(requireMovie(id));
    }

    /** Loads the movie entity for a caller that needs to make changes. */
    public Movie requireMovie(long id) {
        return movies.findByMovieIdAndIsDeletedFalse(id)
                .orElseThrow(
                        () ->
                                ApiException.notFound(
                                        HttpErrorCode.MOVIE_NOT_FOUND.name(),
                                        HttpErrorCode.MOVIE_NOT_FOUND.getMessage()));
    }

    /** Saves an edited movie and builds its response while associations are available. */
    @Transactional
    public MovieResponse save(Movie movie) {
        return mapper.movie(movies.saveAndFlush(movie));
    }

    /** Admin page of movies, in createdAt order. */
    public Page<MovieResponse> searchMovies(MovieFilter filter) {
        return movies.findAll(
                        CatalogSpecification.movies(filter), PaginationUtils.createPageable(filter))
                .map(mapper::movie);
    }

    private List<MovieResponse> read(Specification<Movie> filter, PageRequest page) {
        return movies.findBy(filter, query -> query.slice(page)).map(mapper::movie).getContent();
    }
}
