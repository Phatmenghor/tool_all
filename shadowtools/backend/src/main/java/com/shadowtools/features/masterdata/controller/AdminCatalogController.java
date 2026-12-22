package com.shadowtools.features.masterdata.controller;

import com.shadowtools.features.masterdata.dto.filter.CatalogFilterRequest;
import com.shadowtools.features.masterdata.dto.request.CatalogCreateRequest;
import com.shadowtools.features.masterdata.dto.request.CatalogUpdateRequest;
import com.shadowtools.features.masterdata.dto.response.CatalogSummary;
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

/** Exposes catalog administration endpoints. */
@RestController
@RequestMapping("/api/v1/admin/catalogs")
@RequiredArgsConstructor
public class AdminCatalogController {

    private final CatalogService catalogService;

    @GetMapping
    public ResponseEntity<ApiResponse<List<CatalogSummary>>> catalogs() {
        return ResponseEntity.ok(
                ApiResponse.success(
                        "Catalogs retrieved successfully",
                        catalogService.getAllCatalogsForAdmin()));
    }

    @PostMapping("/all")
    public ResponseEntity<ApiResponse<PaginationResponse<CatalogSummary>>> searchCatalogs(
            @Valid @RequestBody CatalogFilterRequest filter) {
        return ResponseEntity.ok(
                ApiResponse.success(
                        "Catalogs retrieved successfully",
                        catalogService.searchCatalogs(filter)));
    }

    @GetMapping("/{id}")
    public ResponseEntity<ApiResponse<CatalogSummary>> getCatalog(@PathVariable UUID id) {
        return ResponseEntity.ok(
                ApiResponse.success(
                        "Catalog retrieved successfully", catalogService.getCatalogById(id)));
    }

    @PostMapping
    public ResponseEntity<ApiResponse<CatalogSummary>> createCatalog(
            @Valid @RequestBody CatalogCreateRequest create) {
        return ResponseEntity.status(HttpStatus.CREATED)
                .body(
                        ApiResponse.success(
                                "Catalog created successfully",
                                catalogService.createCatalog(create)));
    }

    @PutMapping("/{id}")
    public ResponseEntity<ApiResponse<CatalogSummary>> updateCatalog(
            @PathVariable UUID id, @Valid @RequestBody CatalogUpdateRequest update) {
        return ResponseEntity.ok(
                ApiResponse.success(
                        "Catalog updated successfully",
                        catalogService.updateCatalog(id, update)));
    }

    @DeleteMapping("/{id}")
    public ResponseEntity<ApiResponse<Void>> deleteCatalog(@PathVariable UUID id) {
        catalogService.deleteCatalog(id);
        return ResponseEntity.ok(ApiResponse.success("Catalog deleted successfully"));
    }
}
