package com.movie.features.masterdata.controller;

import com.movie.features.masterdata.dto.filter.CatalogFilter;
import com.movie.features.masterdata.dto.request.MovieGroupRequest;
import com.movie.features.masterdata.dto.response.MovieGroupResponse;
import com.movie.features.masterdata.service.MovieGroupService;
import com.movie.shared.dto.ApiResponse;
import com.movie.shared.dto.PaginationResponse;
import com.movie.shared.constant.ApiPaths;

import jakarta.validation.Valid;

import lombok.RequiredArgsConstructor;

import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.*;

import java.util.UUID;

@RestController
@RequestMapping(ApiPaths.ADMIN_GROUPS)
@RequiredArgsConstructor
public class AdminGroupController {
    private final MovieGroupService service;

    @GetMapping(ApiPaths.ID)
    public ApiResponse<MovieGroupResponse> get(@PathVariable UUID id) {
        return ApiResponse.success("Group retrieved successfully", service.get(id));
    }

    @PostMapping(ApiPaths.ALL)
    public ApiResponse<PaginationResponse<MovieGroupResponse>> search(
            @Valid @RequestBody CatalogFilter filter) {
        return ApiResponse.success("Records retrieved successfully", service.search(filter));
    }

    @PostMapping
    @ResponseStatus(HttpStatus.CREATED)
    public ApiResponse<MovieGroupResponse> create(@Valid @RequestBody MovieGroupRequest request) {
        return ApiResponse.success("Record created successfully", service.create(request));
    }

    @PutMapping(ApiPaths.ID)
    public ApiResponse<MovieGroupResponse> update(
            @PathVariable UUID id, @Valid @RequestBody MovieGroupRequest request) {
        return ApiResponse.success("Record updated successfully", service.update(id, request));
    }

    @DeleteMapping(ApiPaths.ID)
    public ApiResponse<MovieGroupResponse> delete(@PathVariable UUID id) {
        return ApiResponse.success("Record deleted successfully", service.delete(id));
    }
}
