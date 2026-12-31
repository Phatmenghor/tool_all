package com.movie.features.masterdata.controller;

import com.movie.features.masterdata.dto.filter.CatalogFilter;
import com.movie.features.masterdata.dto.request.CategoryRequest;
import com.movie.features.masterdata.dto.response.CategoryResponse;
import com.movie.features.masterdata.service.CategoryService;
import com.movie.shared.dto.ApiResponse;
import com.movie.shared.dto.PaginationResponse;
import com.movie.shared.constant.ApiPaths;

import jakarta.validation.Valid;

import lombok.RequiredArgsConstructor;

import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.*;

import java.util.UUID;

@RestController
@RequestMapping(ApiPaths.ADMIN_CATEGORIES)
@RequiredArgsConstructor
public class AdminCategoryController {
    private final CategoryService service;

    @GetMapping(ApiPaths.ID)
    public ApiResponse<CategoryResponse> get(@PathVariable UUID id) {
        return ApiResponse.success("Category retrieved successfully", service.get(id));
    }

    @PostMapping(ApiPaths.ALL)
    public ApiResponse<PaginationResponse<CategoryResponse>> search(
            @Valid @RequestBody CatalogFilter filter) {
        return ApiResponse.success("Records retrieved successfully", service.search(filter));
    }

    @PostMapping
    @ResponseStatus(HttpStatus.CREATED)
    public ApiResponse<CategoryResponse> create(@Valid @RequestBody CategoryRequest request) {
        return ApiResponse.success("Record created successfully", service.create(request));
    }

    @PutMapping(ApiPaths.ID)
    public ApiResponse<CategoryResponse> update(
            @PathVariable UUID id, @Valid @RequestBody CategoryRequest request) {
        return ApiResponse.success("Record updated successfully", service.update(id, request));
    }

    @DeleteMapping(ApiPaths.ID)
    public ApiResponse<CategoryResponse> delete(@PathVariable UUID id) {
        return ApiResponse.success("Record deleted successfully", service.delete(id));
    }
}
