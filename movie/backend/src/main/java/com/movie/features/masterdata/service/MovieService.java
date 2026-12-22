package com.movie.features.masterdata.service;

import com.movie.features.masterdata.dto.filter.MovieFilter;
import com.movie.features.masterdata.dto.filter.MovieHomeFilter;
import com.movie.features.masterdata.dto.filter.PublicMovieFilter;
import com.movie.features.masterdata.dto.request.MovieRequest;
import com.movie.features.masterdata.dto.response.HomeResponse;
import com.movie.features.masterdata.dto.response.MovieResponse;
import com.movie.shared.dto.PaginationResponse;

import java.util.UUID;

public interface MovieService {
    PaginationResponse<MovieResponse> searchMovies(MovieFilter filter);

    MovieResponse getMovie(UUID id);

    MovieResponse createMovie(MovieRequest movie);

    MovieResponse updateMovie(UUID id, MovieRequest movie);

    MovieResponse deleteMovie(UUID id);

    PaginationResponse<MovieResponse> movies(PublicMovieFilter filter);

    HomeResponse home(MovieHomeFilter filter);
}
