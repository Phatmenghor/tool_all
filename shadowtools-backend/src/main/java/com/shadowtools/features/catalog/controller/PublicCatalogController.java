package com.shadowtools.features.catalog.controller;

import com.shadowtools.features.catalog.dto.CatalogDtos.*;
import com.shadowtools.features.catalog.service.CatalogService;
import com.shadowtools.shared.dto.ApiResponse;
import com.shadowtools.shared.dto.PaginationResponse;
import jakarta.validation.Valid;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.validation.annotation.Validated;
import org.springframework.web.bind.annotation.*;

import java.util.List;

@RestController
@RequestMapping("/api/v1/public")
@RequiredArgsConstructor
@Validated
public class PublicCatalogController {

    private final CatalogService catalogService;

    /** Categories that have usable tools; optional {@code search} narrows them by name or slug (used by the category combobox). */
    @GetMapping("/categories")
    public ResponseEntity<ApiResponse<List<CategorySummary>>> categories(@RequestParam(required = false) @Size(max = 60) String search) {
        List<CategorySummary> all = catalogService.getCategories();
        if (search != null && !search.isBlank()) {
            String q = search.trim().toLowerCase(java.util.Locale.ROOT);
            all = all.stream().filter(c -> c.name().toLowerCase(java.util.Locale.ROOT).contains(q) || c.slug().contains(q)).toList();
        }
        return ResponseEntity.ok(ApiResponse.success("Categories retrieved successfully", all));
    }

    @PostMapping("/tools/all")
    public ResponseEntity<ApiResponse<PaginationResponse<ToolSummary>>> tools(@Valid @RequestBody ToolFilterRequest filter) {
        return ResponseEntity.ok(ApiResponse.success("Tools retrieved successfully", catalogService.searchTools(filter, false)));
    }

    @GetMapping("/tools/popular")
    public ResponseEntity<ApiResponse<List<ToolSummary>>> popular(@RequestParam(defaultValue = "8") @Min(1) @Max(50) int limit) {
        return ResponseEntity.ok(ApiResponse.success("Popular tools retrieved successfully", catalogService.getPopular(limit)));
    }

    @GetMapping("/tools/recent")
    public ResponseEntity<ApiResponse<List<ToolSummary>>> recent(@RequestParam(defaultValue = "8") @Min(1) @Max(50) int limit) {
        return ResponseEntity.ok(ApiResponse.success("Recent tools retrieved successfully", catalogService.getRecent(limit)));
    }

    @GetMapping("/tools/featured")
    public ResponseEntity<ApiResponse<List<ToolSummary>>> featured(@RequestParam(defaultValue = "8") @Min(1) @Max(50) int limit) {
        return ResponseEntity.ok(ApiResponse.success("Featured tools retrieved successfully", catalogService.getFeatured(limit)));
    }

    @GetMapping("/tools/{slug}")
    public ResponseEntity<ApiResponse<ToolDetail>> tool(
            @PathVariable @NotBlank @Pattern(regexp = "^[a-z0-9-]+$") @Size(max = 100) String slug) {
        return ResponseEntity.ok(ApiResponse.success("Tool retrieved successfully", catalogService.getTool(slug)));
    }

    /** Paths of every indexable page (used by the front end to render sitemap.xml). */
    @GetMapping("/sitemap")
    public ResponseEntity<ApiResponse<List<SitemapEntry>>> sitemap() {
        return ResponseEntity.ok(ApiResponse.success("Sitemap entries retrieved successfully", catalogService.getSitemapEntries()));
    }
}
