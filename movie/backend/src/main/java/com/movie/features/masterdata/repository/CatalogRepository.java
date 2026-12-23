package com.movie.features.masterdata.repository;

import com.movie.config.CatalogProperties;
import com.movie.exception.ApiException;
import com.movie.features.masterdata.dto.filter.MovieFilter;
import com.movie.features.masterdata.dto.filter.PublicMovieFilter;
import com.movie.features.masterdata.dto.response.HomeResponse;
import com.movie.features.masterdata.dto.response.MovieResponse;
import com.movie.features.masterdata.mapper.CatalogMapper;
import com.movie.features.masterdata.models.Movie;
import com.movie.features.masterdata.specification.CatalogSpecification;
import com.movie.features.middleware.providers.service.VideoProviderIntegration;
import com.movie.shared.constant.HttpErrorCode;
import com.movie.shared.pagination.PaginationUtils;
import com.movie.shared.specification.BaseSpecification;

import lombok.RequiredArgsConstructor;

import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Sort;
import org.springframework.data.jpa.domain.Specification;
import org.springframework.stereotype.Repository;
import org.springframework.transaction.annotation.Transactional;

import java.util.List;
import java.util.UUID;

/** Movie reads for the public site and the admin list, mapped with resolved playback URLs. */
@Repository
@RequiredArgsConstructor
@Transactional(readOnly = true)
public class CatalogRepository {
    private static final Sort NEWEST = PaginationUtils.sort("DESC");
    private static final Sort TOP_RATED = Sort.by(Sort.Direction.DESC, "rating", "id");

    private final MovieRepository movies;
    private final CatalogMapper mapper;
    private final CatalogProperties properties;
    private final VideoProviderIntegration integration;

    /** A public page, using the configured default size when omitted. */
    public Page<MovieResponse> movies(PublicMovieFilter query) {
        int pageSize =
                query.getPageSize() == null ? properties.getPublicPageSize() : query.getPageSize();
        return movies.findAll(
                        CatalogSpecification.movies(query),
                        PaginationUtils.createPageable(
                                query.getPageNo(), pageSize, query.getSortDirection()))
                .map(this::toResponse);
    }

    /** Bounded catalog read for a public homepage section. */
    public List<MovieResponse> row(Specification<Movie> filter, int size, boolean topRated) {
        var page = PageRequest.of(0, size, topRated ? TOP_RATED : NEWEST);
        return movies.findBy(BaseSpecification.<Movie>active().and(filter), q -> q.slice(page))
                .map(this::toResponse)
                .getContent();
    }

    /** Builds all four curated homepage sections. */
    public HomeResponse home(Specification<Movie> filters) {
        return new HomeResponse(
                row(
                        filters.and(CatalogSpecification.homeGroup(properties.getFeaturedGroup())),
                        properties.getFeaturedSize(),
                        false),
                row(
                        filters.and(CatalogSpecification.homeGroup(properties.getTrendingGroup())),
                        properties.getTrendingSize(),
                        false),
                row(filters, properties.getRowSize(), false),
                row(filters, properties.getRowSize(), true));
    }

    /** One movie by its UUID. */
    public MovieResponse findMovie(UUID id) {
        return toResponse(requireMovie(id));
    }

    /** Loads the movie entity for a caller that needs to make changes. */
    public Movie requireMovie(UUID id) {
        return movies.findByIdAndIsDeletedFalse(id)
                .orElseThrow(
                        () ->
                                ApiException.notFound(
                                        HttpErrorCode.MOVIE_NOT_FOUND.name(),
                                        HttpErrorCode.MOVIE_NOT_FOUND.getMessage()));
    }

    /** Saves an edited movie and builds its response while associations are available. */
    @Transactional
    public MovieResponse save(Movie movie) {
        return toResponse(movies.saveAndFlush(movie));
    }

    /** Admin page of movies, in createdAt order. */
    public Page<MovieResponse> searchMovies(MovieFilter filter) {
        return movies.findAll(
                        CatalogSpecification.movies(filter), PaginationUtils.createPageable(filter))
                .map(this::toResponse);
    }

    public MovieResponse toResponse(Movie movie) {
        String embedUrl =
                integration != null
                                && movie.getProvider() != null
                                && movie.getEmbedUrl() != null
                        ? integration.embed(
                                movie.getProvider(),
                                movie.getEmbedUrl(),
                                movie.getExternalVideoId())
                        : movie.getEmbedUrl();
        return mapper.movie(movie, embedUrl);
    }
}
