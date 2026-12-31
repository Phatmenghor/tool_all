package com.shadowtools.features.catalog.masterdata.controller;

import com.shadowtools.shared.constants.PathSegments;

import com.shadowtools.shared.constants.ApiPaths;

import com.shadowtools.features.catalog.masterdata.dto.filter.ToolFilterRequest;
import com.shadowtools.features.catalog.masterdata.dto.response.ToolSummary;
import com.shadowtools.features.catalog.masterdata.service.CategoryService;
import com.shadowtools.shared.dto.ApiResponse;
import com.shadowtools.shared.dto.PaginationResponse;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.validation.annotation.Validated;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

/** Admin tool listing: every tool that is not deleted, whatever its status. */
@RestController
@RequestMapping(ApiPaths.ADMIN_TOOLS)
@RequiredArgsConstructor
@Validated
public class AdminToolListController {

    private final CategoryService categoryService;

    @PostMapping(PathSegments.ALL)
    public ResponseEntity<ApiResponse<PaginationResponse<ToolSummary>>> all(
            @Valid @RequestBody ToolFilterRequest filter) {
        return ResponseEntity.ok(
                ApiResponse.success(
                        "Tools retrieved successfully", categoryService.searchTools(filter, true, "en")));
    }
}
