package com.movie.features.masterdata.service.impl;

import static com.movie.shared.constant.CatalogConstants.MAX_MOVIE_TITLE_LENGTH;

import com.movie.config.CatalogProperties;
import com.movie.exception.ApiException;
import com.movie.features.masterdata.dto.filter.MovieFilter;
import com.movie.features.masterdata.dto.filter.MovieQuery;
import com.movie.features.masterdata.dto.request.MovieRequest;
import com.movie.features.masterdata.dto.response.CategoryResponse;
import com.movie.features.masterdata.dto.response.HomeResponse;
import com.movie.features.masterdata.dto.response.MovieGroupResponse;
import com.movie.features.masterdata.dto.response.MovieResponse;
import com.movie.features.masterdata.dto.response.MovieTypeResponse;
import com.movie.features.masterdata.mapper.CatalogMapper;
import com.movie.features.masterdata.models.Movie;
import com.movie.features.masterdata.repository.CatalogRepository;
import com.movie.features.masterdata.service.CatalogService;
import com.movie.features.masterdata.service.CategoryService;
import com.movie.features.masterdata.service.MovieGroupService;
import com.movie.features.masterdata.service.MovieTypeService;
import com.movie.features.masterdata.service.PublicCatalogService;
import com.movie.features.masterdata.specification.CatalogSpecification;
import com.movie.shared.dto.PaginationResponse;
import com.movie.shared.mapper.PaginationMapper;

import lombok.RequiredArgsConstructor;

import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.util.List;

/** Handles movie writes and public and administrative catalog reads. */
@Service
@RequiredArgsConstructor
public class CatalogServiceImpl implements CatalogService, PublicCatalogService {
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
                categories.association(
                        request.getCategory_id(), record.getCategory(), "Category does not exist"),
                movieTypes.association(
                        request.getMovie_type_id(),
                        record.getMovieType(),
                        "Movie type does not exist"),
                groups.association(
                        request.getGroup_id(), record.getGroup(), "Group does not exist"),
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
    public List<MovieResponse> movies(MovieQuery query) {
        return repository.movies(query);
    }

    @Override
    public HomeResponse home(Long category, Long movieType, Long group) {
        var filters = CatalogSpecification.movieAssociations(category, movieType, group);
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

    @Override
    public List<CategoryResponse> categories() {
        return categories.published();
    }

    @Override
    public List<MovieTypeResponse> movieTypes() {
        return movieTypes.published();
    }

    @Override
    public List<MovieGroupResponse> groups() {
        return groups.published();
    }
}
