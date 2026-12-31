package com.movie.features.masterdata.controller;

import com.movie.features.masterdata.dto.filter.MovieFilter;
import com.movie.features.masterdata.dto.request.MovieRequest;
import com.movie.features.masterdata.dto.response.MovieResponse;
import com.movie.features.masterdata.service.MovieService;
import com.movie.shared.dto.ApiResponse;
import com.movie.shared.dto.PaginationResponse;
import com.movie.shared.constant.ApiPaths;

import jakarta.validation.Valid;

import lombok.RequiredArgsConstructor;

import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.*;

import java.util.UUID;

@RestController
@RequestMapping(ApiPaths.ADMIN_MOVIES)
@RequiredArgsConstructor
public class AdminMovieController {
    private final MovieService service;

    @GetMapping(ApiPaths.ID)
    public ApiResponse<MovieResponse> getMovie(@PathVariable UUID id) {
        return ApiResponse.success("Movie retrieved successfully", service.getMovie(id));
    }

    @PostMapping(ApiPaths.ALL)
    public ApiResponse<PaginationResponse<MovieResponse>> search(
            @Valid @RequestBody MovieFilter filter) {
        return ApiResponse.success("Records retrieved successfully", service.searchMovies(filter));
    }

    @PostMapping
    @ResponseStatus(HttpStatus.CREATED)
    public ApiResponse<MovieResponse> create(@Valid @RequestBody MovieRequest request) {
        return ApiResponse.success("Record created successfully", service.createMovie(request));
    }

    @PutMapping(ApiPaths.ID)
    public ApiResponse<MovieResponse> update(
            @PathVariable UUID id, @Valid @RequestBody MovieRequest request) {
        return ApiResponse.success("Record updated successfully", service.updateMovie(id, request));
    }

    @DeleteMapping(ApiPaths.ID)
    public ApiResponse<MovieResponse> delete(@PathVariable UUID id) {
        return ApiResponse.success("Record deleted successfully", service.deleteMovie(id));
    }
}
