package com.movie.features.masterdata.service.impl;

import static com.movie.features.middleware.files.constant.FileHttp.MAX_IMAGE_PATH_LENGTH;
import static com.movie.shared.constant.CatalogConstants.MAX_MOVIE_TITLE_LENGTH;
import static com.movie.shared.constant.VideoConstants.PEERTUBE;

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
import com.movie.features.middleware.files.service.FileService;
import com.movie.features.middleware.providers.component.VideoUrls;
import com.movie.features.middleware.providers.dto.Parsed;
import com.movie.features.video.component.ApprovedOrigins;
import com.movie.shared.dto.PaginationResponse;
import com.movie.shared.mapper.PaginationMapper;

import lombok.RequiredArgsConstructor;

import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.util.Set;
import java.util.UUID;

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
    private final FileService files;
    private final ApprovedOrigins origins;

    @Override
    public PaginationResponse<MovieResponse> searchMovies(MovieFilter filter) {
        return pagination.toPaginationResponse(repository.searchMovies(filter));
    }

    @Override
    public MovieResponse getMovie(UUID id) {
        return repository.findMovie(id);
    }

    @Transactional
    @Override
    public MovieResponse createMovie(MovieRequest movie) {
        return saveMovie(new Movie(), movie);
    }

    @Transactional
    @Override
    public MovieResponse updateMovie(UUID id, MovieRequest movie) {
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

        if (request.getThumbnail_url() != null) {
            String thumbnail =
                    files == null
                            ? (request.getThumbnail_url().isBlank()
                                    ? null
                                    : request.getThumbnail_url())
                            : files.asset(request.getThumbnail_url());
            if (thumbnail != null && thumbnail.length() > MAX_IMAGE_PATH_LENGTH) {
                throw ApiException.badRequest(
                        "Thumbnail URL exceeds " + MAX_IMAGE_PATH_LENGTH + " characters");
            }
            if (files != null) {
                files.deleteReplacedPath(record.getThumbnailUrl(), thumbnail);
            }
            record.setThumbnailUrl(thumbnail);
        }

        if (request.getVideo_url() != null) {
            if (request.getVideo_url().isBlank()) {
                record.setProvider(null);
                record.setVideoUrl(null);
                record.setEmbedUrl(null);
                record.setExternalVideoId(null);
                record.setDurationSeconds(null);
            } else {
                String provider = request.getProvider();
                Set<String> approved =
                        PEERTUBE.equals(provider) && origins != null ? origins.all() : Set.of();
                Parsed parsed = VideoUrls.parse(provider, request.getVideo_url(), approved);
                record.setProvider(parsed.getProvider());
                record.setVideoUrl(parsed.getSourceUrl());
                record.setEmbedUrl(parsed.getEmbedUrl());
                record.setExternalVideoId(parsed.getExternalId());
            }
        }
        if (request.getDuration_seconds() != null) {
            if (request.getDuration_seconds() < 0) {
                throw ApiException.badRequest("Duration must be non-negative");
            }
            record.setDurationSeconds(request.getDuration_seconds());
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
    public MovieResponse deleteMovie(UUID id) {
        var movie = repository.requireMovie(id);
        if (files != null) {
            files.deleteReplacedPath(movie.getThumbnailUrl(), null);
        }
        movie.softDelete();
        return repository.toResponse(movie);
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
        return repository.home(filters);
    }
}
