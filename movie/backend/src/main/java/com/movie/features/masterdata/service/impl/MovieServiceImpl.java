package com.movie.features.masterdata.service.impl;

import static com.movie.shared.constant.CatalogConstants.MAX_MOVIE_TITLE_LENGTH;

import com.movie.config.CatalogProperties;
import com.movie.exception.ApiException;
import com.movie.features.masterdata.dto.filter.MovieFilter;
import com.movie.features.masterdata.dto.filter.MovieHomeFilter;
import com.movie.features.masterdata.dto.filter.PublicMovieFilter;
import com.movie.features.masterdata.dto.request.MovieRequest;
import com.movie.features.masterdata.dto.response.HomeResponse;
import com.movie.features.masterdata.dto.response.MovieResponse;
import com.movie.features.masterdata.mapper.CatalogMapper;
import com.movie.features.masterdata.models.Movie;
import com.movie.features.masterdata.repository.CatalogRepository;
import com.movie.features.masterdata.service.CategoryService;
import com.movie.features.masterdata.service.MovieGroupService;
import com.movie.features.masterdata.service.MovieService;
import com.movie.features.masterdata.service.MovieTypeService;
import com.movie.features.masterdata.specification.CatalogSpecification;
import com.movie.shared.dto.PaginationResponse;
import com.movie.shared.mapper.PaginationMapper;

import lombok.RequiredArgsConstructor;

import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;

/** Handles movie writes and public and administrative catalog reads. */
@Service
@RequiredArgsConstructor
public class MovieServiceImpl implements MovieService {
    private final CategoryService categories;
    private final MovieTypeService movieTypes;
    private final MovieGroupService groups;
    private final CatalogRepository repository;
    private final CatalogMapper mapper;
    private final PaginationMapper pagination;
    private final CatalogProperties properties;

    @Override
    public PaginationResponse<MovieResponse> searchMovies(MovieFilter filter) {
        return pagination.toPaginationResponse(repository.searchMovies(filter));
    }

    @Override
    public MovieResponse getMovie(long id) {
        return repository.findMovie(id);
    }

    @Transactional
    @Override
    public MovieResponse createMovie(MovieRequest movie) {
        return saveMovie(new Movie(), movie);
    }

    @Transactional
    @Override
    public MovieResponse updateMovie(long id, MovieRequest movie) {
        return saveMovie(repository.requireMovie(id), movie);
    }

    private MovieResponse saveMovie(Movie record, MovieRequest request) {
        var rating = request.getRating();
        if (rating == null
                || rating.compareTo(BigDecimal.ZERO) < 0
                || rating.compareTo(BigDecimal.TEN) > 0) {
            throw ApiException.badRequest("Rating must be between 0 and 10");
        }
        String title = request.getTitle();
        if (title == null || title.isBlank() || title.length() > MAX_MOVIE_TITLE_LENGTH) {
            throw ApiException.badRequest("Required text exceeds its allowed length or is missing");
        }

        mapper.updateMovie(
                request,
                title,
                categories.association(request.getCategory_id(), record.getCategory()),
                movieTypes.association(request.getMovie_type_id(), record.getMovieType()),
                groups.association(request.getGroup_id(), record.getGroup()),
                record);
        return repository.save(record);
    }

    @Transactional
    @Override
    public MovieResponse deleteMovie(long id) {
        var movie = repository.requireMovie(id);
        movie.softDelete();
        return mapper.movie(movie);
    }

    @Override
    public PaginationResponse<MovieResponse> movies(PublicMovieFilter query) {
        return pagination.toPaginationResponse(repository.movies(query));
    }

    @Override
    public HomeResponse home(MovieHomeFilter filter) {
        var filters =
                CatalogSpecification.movieAssociations(
                        filter.getCategoryId(), filter.getMovieTypeId(), filter.getGroupId());
        return new HomeResponse(
                repository.row(
                        filters.and(CatalogSpecification.homeGroup(properties.getFeaturedGroup())),
                        properties.getFeaturedSize(),
                        false),
                repository.row(
                        filters.and(CatalogSpecification.homeGroup(properties.getTrendingGroup())),
                        properties.getTrendingSize(),
                        false),
                repository.row(filters, properties.getRowSize(), false),
                repository.row(filters, properties.getRowSize(), true));
    }
}
