package com.shadowtools.features.catalog.controller;

import com.shadowtools.features.catalog.dto.CatalogDtos.*;
import com.shadowtools.features.catalog.service.CatalogService;
import com.shadowtools.features.jobs.service.ProcessingLimitService;
import com.shadowtools.security.SecurityUtils;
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
    private final ProcessingLimitService limitService;
    private final SecurityUtils securityUtils;

    private static String normLocale(String lang, String acceptLang) {
        String candidate = (lang != null && !lang.isBlank()) ? lang : acceptLang;
        if (candidate != null) {
            String low = candidate.trim().toLowerCase(java.util.Locale.ROOT);
            if (low.startsWith("kh") || low.startsWith("km")) return "kh";
        }
        return "en";
    }

    /** Categories that have usable tools; optional {@code search} narrows them by name or slug (used by the category combobox). */
    @GetMapping("/categories")
    public ResponseEntity<ApiResponse<List<CategorySummary>>> categories(
            @RequestParam(required = false) @Size(max = 60) String search,
            @RequestParam(required = false) String lang,
            @RequestHeader(value = "Accept-Language", required = false) String acceptLang) {
        List<CategorySummary> all = catalogService.getCategories(normLocale(lang, acceptLang));
        if (search != null && !search.isBlank()) {
            String q = search.trim().toLowerCase(java.util.Locale.ROOT);
            all = all.stream().filter(c -> c.name().toLowerCase(java.util.Locale.ROOT).contains(q) || c.slug().contains(q)).toList();
        }
        return ResponseEntity.ok(ApiResponse.success("Categories retrieved successfully", all));
    }

    @PostMapping("/tools/all")
    public ResponseEntity<ApiResponse<PaginationResponse<ToolSummary>>> tools(
            @Valid @RequestBody ToolFilterRequest filter,
            @RequestParam(required = false) String lang,
            @RequestHeader(value = "Accept-Language", required = false) String acceptLang) {
        return ResponseEntity.ok(ApiResponse.success("Tools retrieved successfully", catalogService.searchTools(filter, false, normLocale(lang, acceptLang))));
    }

    @GetMapping("/tools/popular")
    public ResponseEntity<ApiResponse<List<ToolSummary>>> popular(
            @RequestParam(defaultValue = "8") @Min(1) @Max(50) int limit,
            @RequestParam(required = false) String lang,
            @RequestHeader(value = "Accept-Language", required = false) String acceptLang) {
        return ResponseEntity.ok(ApiResponse.success("Popular tools retrieved successfully", catalogService.getPopular(limit, normLocale(lang, acceptLang))));
    }

    @GetMapping("/tools/recent")
    public ResponseEntity<ApiResponse<List<ToolSummary>>> recent(
            @RequestParam(defaultValue = "8") @Min(1) @Max(50) int limit,
            @RequestParam(required = false) String lang,
            @RequestHeader(value = "Accept-Language", required = false) String acceptLang) {
        return ResponseEntity.ok(ApiResponse.success("Recent tools retrieved successfully", catalogService.getRecent(limit, normLocale(lang, acceptLang))));
    }

    @GetMapping("/tools/{slug}")
    public ResponseEntity<ApiResponse<ToolDetail>> tool(
            @PathVariable @NotBlank @Pattern(regexp = "^[a-z0-9-]+$") @Size(max = 100) String slug,
            @RequestParam(required = false) String lang,
            @RequestHeader(value = "Accept-Language", required = false) String acceptLang) {
        return ResponseEntity.ok(ApiResponse.success("Tool retrieved successfully", catalogService.getTool(slug, normLocale(lang, acceptLang))));
    }

    /** Paths of every indexable page (used by the front end to render sitemap.xml). */
    @GetMapping("/sitemap")
    public ResponseEntity<ApiResponse<List<SitemapEntry>>> sitemap() {
        return ResponseEntity.ok(ApiResponse.success("Sitemap entries retrieved successfully", catalogService.getSitemapEntries()));
    }

    /** Active upload and processing limits (single source of truth for the frontend workspace). */
    @GetMapping("/limits")
    public ResponseEntity<ApiResponse<ProcessingLimitService.Limits>> limits() {
        return ResponseEntity.ok(ApiResponse.success("Limits retrieved successfully", limitService.limits(securityUtils.getCurrentUserOptional())));
    }
}
