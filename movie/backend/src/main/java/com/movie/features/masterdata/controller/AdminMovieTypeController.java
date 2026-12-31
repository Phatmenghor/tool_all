package com.movie.features.masterdata.controller;

import com.movie.features.masterdata.dto.filter.CatalogFilter;
import com.movie.features.masterdata.dto.request.MovieTypeRequest;
import com.movie.features.masterdata.dto.response.MovieTypeResponse;
import com.movie.features.masterdata.service.MovieTypeService;
import com.movie.shared.dto.ApiResponse;
import com.movie.shared.dto.PaginationResponse;
import com.movie.shared.constant.ApiPaths;

import jakarta.validation.Valid;

import lombok.RequiredArgsConstructor;

import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.*;

import java.util.UUID;

@RestController
@RequestMapping(ApiPaths.ADMIN_MOVIE_TYPES)
@RequiredArgsConstructor
public class AdminMovieTypeController {
    private final MovieTypeService service;

    @GetMapping(ApiPaths.ID)
    public ApiResponse<MovieTypeResponse> get(@PathVariable UUID id) {
        return ApiResponse.success("Movie type retrieved successfully", service.get(id));
    }

    @PostMapping(ApiPaths.ALL)
    public ApiResponse<PaginationResponse<MovieTypeResponse>> search(
            @Valid @RequestBody CatalogFilter filter) {
        return ApiResponse.success("Records retrieved successfully", service.search(filter));
    }

    @PostMapping
    @ResponseStatus(HttpStatus.CREATED)
    public ApiResponse<MovieTypeResponse> create(@Valid @RequestBody MovieTypeRequest request) {
        return ApiResponse.success("Record created successfully", service.create(request));
    }

    @PutMapping(ApiPaths.ID)
    public ApiResponse<MovieTypeResponse> update(
            @PathVariable UUID id, @Valid @RequestBody MovieTypeRequest request) {
        return ApiResponse.success("Record updated successfully", service.update(id, request));
    }

    @DeleteMapping(ApiPaths.ID)
    public ApiResponse<MovieTypeResponse> delete(@PathVariable UUID id) {
        return ApiResponse.success("Record deleted successfully", service.delete(id));
    }
}
