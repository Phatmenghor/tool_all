package com.shadowtools.features.masterdata.controller;

import com.shadowtools.features.masterdata.dto.filter.CategoryFilterRequest;
import com.shadowtools.features.masterdata.dto.request.CategoryCreateRequest;
import com.shadowtools.features.masterdata.dto.request.CategoryUpdateRequest;
import com.shadowtools.features.masterdata.dto.response.CategorySummary;
import com.shadowtools.features.masterdata.service.CatalogService;
import com.shadowtools.shared.dto.ApiResponse;
import com.shadowtools.shared.dto.PaginationResponse;
import jakarta.validation.Valid;
import java.util.List;
import java.util.UUID;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

/** Exposes category administration endpoints. */
@RestController
@RequestMapping("/api/v1/admin/categories")
@RequiredArgsConstructor
public class AdminCategoryController {

    private final CatalogService catalogService;

    @GetMapping
    public ResponseEntity<ApiResponse<List<CategorySummary>>> categories() {
        return ResponseEntity.ok(
                ApiResponse.success(
                        "Categories retrieved successfully",
                        catalogService.getAllCategoriesForAdmin()));
    }

    @PostMapping("/all")
    public ResponseEntity<ApiResponse<PaginationResponse<CategorySummary>>> searchCategories(
            @Valid @RequestBody CategoryFilterRequest filter) {
        return ResponseEntity.ok(
                ApiResponse.success(
                        "Categories retrieved successfully",
                        catalogService.searchCategories(filter)));
    }

    @GetMapping("/{id}")
    public ResponseEntity<ApiResponse<CategorySummary>> getCategory(@PathVariable UUID id) {
        return ResponseEntity.ok(
                ApiResponse.success(
                        "Category retrieved successfully", catalogService.getCategoryById(id)));
    }

    @PostMapping
    public ResponseEntity<ApiResponse<CategorySummary>> createCategory(
            @Valid @RequestBody CategoryCreateRequest create) {
        return ResponseEntity.status(HttpStatus.CREATED)
                .body(
                        ApiResponse.success(
                                "Category created successfully",
                                catalogService.createCategory(create)));
    }

    @PutMapping("/{id}")
    public ResponseEntity<ApiResponse<CategorySummary>> updateCategory(
            @PathVariable UUID id, @Valid @RequestBody CategoryUpdateRequest update) {
        return ResponseEntity.ok(
                ApiResponse.success(
                        "Category updated successfully",
                        catalogService.updateCategory(id, update)));
    }

    @DeleteMapping("/{id}")
    public ResponseEntity<ApiResponse<Void>> deleteCategory(@PathVariable UUID id) {
        catalogService.deleteCategory(id);
        return ResponseEntity.ok(ApiResponse.success("Category deleted successfully"));
    }
}
