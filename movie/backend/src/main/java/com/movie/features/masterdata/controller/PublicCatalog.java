package com.movie.features.masterdata.controller;

import com.movie.features.masterdata.dto.filter.MovieHomeFilter;
import com.movie.features.masterdata.dto.filter.PublicMovieFilter;
import com.movie.features.masterdata.dto.response.CategoryResponse;
import com.movie.features.masterdata.dto.response.HomeResponse;
import com.movie.features.masterdata.dto.response.MovieGroupResponse;
import com.movie.features.masterdata.dto.response.MovieResponse;
import com.movie.features.masterdata.dto.response.MovieTypeResponse;
import com.movie.features.masterdata.service.CategoryService;
import com.movie.features.masterdata.service.MovieGroupService;
import com.movie.features.masterdata.service.MovieService;
import com.movie.features.masterdata.service.MovieTypeService;
import com.movie.shared.dto.ApiResponse;
import com.movie.shared.dto.PageCriteria;
import com.movie.shared.dto.PaginationResponse;

import jakarta.validation.Valid;

import lombok.RequiredArgsConstructor;

import org.springframework.web.bind.annotation.*;

import java.util.UUID;

@RestController
@RequestMapping("/api/v1")
@RequiredArgsConstructor
public class PublicCatalog {
    private final MovieService movies;
    private final CategoryService categories;
    private final MovieTypeService movieTypes;
    private final MovieGroupService groups;

    @PostMapping("/movies/all")
    public ApiResponse<PaginationResponse<MovieResponse>> movies(
            @Valid @RequestBody PublicMovieFilter filter) {
        return ApiResponse.success("Movies retrieved successfully", movies.movies(filter));
    }

    @PostMapping("/movies/home")
    public ApiResponse<HomeResponse> home(@Valid @RequestBody MovieHomeFilter filter) {
        return ApiResponse.success("Home retrieved successfully", movies.home(filter));
    }

    @GetMapping("/movies/{id}")
    public ApiResponse<MovieResponse> movie(@PathVariable UUID id) {
        return ApiResponse.success("Movie retrieved successfully", movies.getMovie(id));
    }

    @PostMapping("/categories/all")
    public ApiResponse<PaginationResponse<CategoryResponse>> categories(
            @Valid @RequestBody PageCriteria filter) {
        return ApiResponse.success(
                "Categories retrieved successfully", categories.published(filter));
    }

    @PostMapping("/movie-types/all")
    public ApiResponse<PaginationResponse<MovieTypeResponse>> movieTypes(
            @Valid @RequestBody PageCriteria filter) {
        return ApiResponse.success(
                "Movie types retrieved successfully", movieTypes.published(filter));
    }

    @PostMapping("/groups/all")
    public ApiResponse<PaginationResponse<MovieGroupResponse>> groups(
            @Valid @RequestBody PageCriteria filter) {
        return ApiResponse.success("Groups retrieved successfully", groups.published(filter));
    }
}
