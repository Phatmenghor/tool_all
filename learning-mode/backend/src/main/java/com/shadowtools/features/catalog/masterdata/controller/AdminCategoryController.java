package com.shadowtools.features.catalog.masterdata.controller;

import com.shadowtools.shared.constants.PathSegments;

import com.shadowtools.shared.constants.ApiPaths;

import com.shadowtools.shared.dto.IdRequest;
import com.shadowtools.features.catalog.masterdata.dto.filter.CategoryFilterRequest;
import com.shadowtools.features.catalog.masterdata.dto.request.CategoryCreateRequest;
import com.shadowtools.features.catalog.masterdata.dto.request.CategoryUpdateRequest;
import com.shadowtools.features.catalog.masterdata.dto.request.ToolLinkRequest;
import com.shadowtools.features.catalog.masterdata.dto.request.ToolMoveRequest;
import com.shadowtools.features.catalog.masterdata.dto.response.CategoryDetailResponse;
import com.shadowtools.features.catalog.masterdata.dto.response.CategorySummary;
import com.shadowtools.features.catalog.masterdata.dto.response.ToolLinksResponse;
import com.shadowtools.features.catalog.masterdata.dto.response.ToolSummary;
import com.shadowtools.features.catalog.masterdata.service.CategoryService;
import com.shadowtools.shared.dto.ApiResponse;
import com.shadowtools.shared.dto.PaginationResponse;
import jakarta.validation.Valid;
import java.util.List;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

/** Category and subcategory administration plus tool placement. Body-based POST only. */
@RestController
@RequestMapping(ApiPaths.ADMIN_CATEGORIES)
@RequiredArgsConstructor
public class AdminCategoryController {

    private final CategoryService categoryService;

    @PostMapping(PathSegments.TREE)
    public ResponseEntity<ApiResponse<List<CategorySummary>>> tree() {
        return ResponseEntity.ok(
                ApiResponse.success(
                        "Category tree retrieved successfully", categoryService.getAdminTree()));
    }

    @PostMapping(PathSegments.ALL)
    public ResponseEntity<ApiResponse<PaginationResponse<CategorySummary>>> searchCategories(
            @Valid @RequestBody CategoryFilterRequest filter) {
        return ResponseEntity.ok(
                ApiResponse.success(
                        "Categories retrieved successfully",
                        categoryService.searchCategories(filter)));
    }

    @PostMapping(PathSegments.GET)
    public ResponseEntity<ApiResponse<CategoryDetailResponse>> getCategory(
            @Valid @RequestBody IdRequest body) {
        return ResponseEntity.ok(
                ApiResponse.success(
                        "Category retrieved successfully",
                        categoryService.getCategoryById(body.getId())));
    }

    @PostMapping(PathSegments.CREATE)
    public ResponseEntity<ApiResponse<CategorySummary>> createCategory(
            @Valid @RequestBody CategoryCreateRequest create) {
        return ResponseEntity.status(HttpStatus.CREATED)
                .body(
                        ApiResponse.success(
                                "Category created successfully",
                                categoryService.createCategory(create)));
    }

    @PostMapping(PathSegments.UPDATE)
    public ResponseEntity<ApiResponse<CategorySummary>> updateCategory(
            @Valid @RequestBody CategoryUpdateRequest update) {
        return ResponseEntity.ok(
                ApiResponse.success(
                        "Category updated successfully", categoryService.updateCategory(update)));
    }

    @PostMapping(PathSegments.DELETE)
    public ResponseEntity<ApiResponse<Void>> deleteCategory(
            @Valid @RequestBody IdRequest body) {
        categoryService.deleteCategory(body.getId());
        return ResponseEntity.ok(ApiResponse.success("Category deleted successfully"));
    }

    @PostMapping("/tools/move")
    public ResponseEntity<ApiResponse<ToolSummary>> moveTool(
            @Valid @RequestBody ToolMoveRequest body) {
        return ResponseEntity.ok(
                ApiResponse.success("Tool moved successfully", categoryService.moveTool(body)));
    }

    @PostMapping("/tools/link")
    public ResponseEntity<ApiResponse<ToolLinksResponse>> linkTool(
            @Valid @RequestBody ToolLinkRequest body) {
        return ResponseEntity.ok(
                ApiResponse.success("Tool linked successfully", categoryService.linkTool(body)));
    }

    @PostMapping("/tools/unlink")
    public ResponseEntity<ApiResponse<ToolLinksResponse>> unlinkTool(
            @Valid @RequestBody ToolLinkRequest body) {
        return ResponseEntity.ok(
                ApiResponse.success(
                        "Tool unlinked successfully", categoryService.unlinkTool(body)));
    }
}
