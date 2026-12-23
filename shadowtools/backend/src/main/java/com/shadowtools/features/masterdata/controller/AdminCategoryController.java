package com.shadowtools.features.masterdata.controller;

import com.shadowtools.features.masterdata.dto.filter.CategoryFilterRequest;
import com.shadowtools.features.masterdata.dto.filter.CategoryToolsQuery;
import com.shadowtools.features.masterdata.dto.request.CategoryCreateRequest;
import com.shadowtools.features.masterdata.dto.request.CategoryIdRequest;
import com.shadowtools.features.masterdata.dto.request.CategoryMoveRequest;
import com.shadowtools.features.masterdata.dto.request.CategoryReorderRequest;
import com.shadowtools.features.masterdata.dto.request.CategoryUpdateRequest;
import com.shadowtools.features.masterdata.dto.request.ToolLinkRequest;
import com.shadowtools.features.masterdata.dto.request.ToolMoveRequest;
import com.shadowtools.features.masterdata.dto.response.CategoryDetailResponse;
import com.shadowtools.features.masterdata.dto.response.CategorySummary;
import com.shadowtools.features.masterdata.dto.response.ToolLinksResponse;
import com.shadowtools.features.masterdata.dto.response.ToolSummary;
import com.shadowtools.features.masterdata.service.CategoryService;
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

/** Category, subcategory and group administration plus tool placement. Body-based POST only. */
@RestController
@RequestMapping("/api/v1/admin/categories")
@RequiredArgsConstructor
public class AdminCategoryController {

    private final CategoryService categoryService;

    @PostMapping("/tree")
    public ResponseEntity<ApiResponse<List<CategorySummary>>> tree() {
        return ResponseEntity.ok(
                ApiResponse.success(
                        "Category tree retrieved successfully", categoryService.getAdminTree()));
    }

    @PostMapping("/all")
    public ResponseEntity<ApiResponse<PaginationResponse<CategorySummary>>> searchCategories(
            @Valid @RequestBody CategoryFilterRequest filter) {
        return ResponseEntity.ok(
                ApiResponse.success(
                        "Categories retrieved successfully",
                        categoryService.searchCategories(filter)));
    }

    @PostMapping("/get")
    public ResponseEntity<ApiResponse<CategoryDetailResponse>> getCategory(
            @Valid @RequestBody CategoryIdRequest body) {
        return ResponseEntity.ok(
                ApiResponse.success(
                        "Category retrieved successfully",
                        categoryService.getCategoryById(body.getId())));
    }

    @PostMapping("/create")
    public ResponseEntity<ApiResponse<CategorySummary>> createCategory(
            @Valid @RequestBody CategoryCreateRequest create) {
        return ResponseEntity.status(HttpStatus.CREATED)
                .body(
                        ApiResponse.success(
                                "Category created successfully",
                                categoryService.createCategory(create)));
    }

    @PostMapping("/update")
    public ResponseEntity<ApiResponse<CategorySummary>> updateCategory(
            @Valid @RequestBody CategoryUpdateRequest update) {
        return ResponseEntity.ok(
                ApiResponse.success(
                        "Category updated successfully", categoryService.updateCategory(update)));
    }

    @PostMapping("/delete")
    public ResponseEntity<ApiResponse<Void>> deleteCategory(
            @Valid @RequestBody CategoryIdRequest body) {
        categoryService.deleteCategory(body.getId());
        return ResponseEntity.ok(ApiResponse.success("Category deleted successfully"));
    }

    @PostMapping("/reorder")
    public ResponseEntity<ApiResponse<List<CategorySummary>>> reorder(
            @Valid @RequestBody CategoryReorderRequest body) {
        return ResponseEntity.ok(
                ApiResponse.success(
                        "Categories reordered successfully", categoryService.reorderCategories(body)));
    }

    @PostMapping("/move")
    public ResponseEntity<ApiResponse<CategorySummary>> move(
            @Valid @RequestBody CategoryMoveRequest body) {
        return ResponseEntity.ok(
                ApiResponse.success(
                        "Category moved successfully", categoryService.moveCategory(body)));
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

    @PostMapping("/tools/list")
    public ResponseEntity<ApiResponse<PaginationResponse<ToolSummary>>> nodeTools(
            @Valid @RequestBody CategoryToolsQuery body) {
        return ResponseEntity.ok(
                ApiResponse.success(
                        "Tools retrieved successfully", categoryService.searchNodeTools(body)));
    }
}
