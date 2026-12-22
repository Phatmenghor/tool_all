package com.shadowtools.features.masterdata.controller;

import com.shadowtools.features.masterdata.dto.filter.CategoryQuery;
import com.shadowtools.features.masterdata.dto.response.CategorySummary;
import com.shadowtools.features.masterdata.dto.response.SitemapEntryResponse;
import com.shadowtools.features.masterdata.dto.response.ToolDetail;
import com.shadowtools.features.masterdata.dto.filter.ToolFilterRequest;
import com.shadowtools.features.masterdata.dto.response.ToolSummary;
import com.shadowtools.features.masterdata.dto.filter.TopToolsQuery;
import com.shadowtools.features.masterdata.service.CatalogService;
import com.shadowtools.features.jobs.service.ProcessingLimitService;
import com.shadowtools.security.SecurityUtils;
import com.shadowtools.shared.dto.ApiResponse;
import com.shadowtools.shared.dto.LocaleQuery;
import com.shadowtools.shared.dto.PaginationResponse;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.validation.annotation.Validated;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.ModelAttribute;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestHeader;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.util.List;

/**
 * Public catalog reads. GET queries bind to validated DTOs ({@code @ModelAttribute}); the tool
 * search takes a JSON body.
 */
@RestController
@RequestMapping("/api/v1/public")
@RequiredArgsConstructor
@Validated
public class PublicCatalogController {

    private static final String ACCEPT_LANGUAGE = "Accept-Language";

    private final CatalogService catalogService;
    private final ProcessingLimitService limitService;
    private final SecurityUtils securityUtils;

    /**
     * Categories that have usable tools; optional {@code search} narrows them by name or slug (used
     * by the category combobox).
     */
    @GetMapping("/categories")
    public ResponseEntity<ApiResponse<List<CategorySummary>>> categories(
            @Valid @ModelAttribute CategoryQuery query,
            @RequestHeader(value = ACCEPT_LANGUAGE, required = false) String acceptLang) {
        return ResponseEntity.ok(
                ApiResponse.success(
                        "Categories retrieved successfully",
                        catalogService.getCategories(query.locale(acceptLang), query.getSearch())));
    }

    @PostMapping("/tools/all")
    public ResponseEntity<ApiResponse<PaginationResponse<ToolSummary>>> tools(
            @Valid @RequestBody ToolFilterRequest filter,
            @Valid @ModelAttribute LocaleQuery locale,
            @RequestHeader(value = ACCEPT_LANGUAGE, required = false) String acceptLang) {
        return ResponseEntity.ok(
                ApiResponse.success(
                        "Tools retrieved successfully",
                        catalogService.searchTools(filter, false, locale.locale(acceptLang))));
    }

    @GetMapping("/tools/popular")
    public ResponseEntity<ApiResponse<List<ToolSummary>>> popular(
            @Valid @ModelAttribute TopToolsQuery query,
            @RequestHeader(value = ACCEPT_LANGUAGE, required = false) String acceptLang) {
        return ResponseEntity.ok(
                ApiResponse.success(
                        "Popular tools retrieved successfully",
                        catalogService.getPopular(query.getLimit(), query.locale(acceptLang))));
    }

    @GetMapping("/tools/recent")
    public ResponseEntity<ApiResponse<List<ToolSummary>>> recent(
            @Valid @ModelAttribute TopToolsQuery query,
            @RequestHeader(value = ACCEPT_LANGUAGE, required = false) String acceptLang) {
        return ResponseEntity.ok(
                ApiResponse.success(
                        "Recent tools retrieved successfully",
                        catalogService.getRecent(query.getLimit(), query.locale(acceptLang))));
    }

    @GetMapping("/tools/{slug}")
    public ResponseEntity<ApiResponse<ToolDetail>> tool(
            @PathVariable @NotBlank @Pattern(regexp = "^[a-z0-9-]+$") @Size(max = 100) String slug,
            @Valid @ModelAttribute LocaleQuery locale,
            @RequestHeader(value = ACCEPT_LANGUAGE, required = false) String acceptLang) {
        return ResponseEntity.ok(
                ApiResponse.success(
                        "Tool retrieved successfully",
                        catalogService.getTool(slug, locale.locale(acceptLang))));
    }

    /** Paths of every indexable page (used by the front end to render sitemap.xml). */
    @GetMapping("/sitemap")
    public ResponseEntity<ApiResponse<List<SitemapEntryResponse>>> sitemap() {
        return ResponseEntity.ok(
                ApiResponse.success(
                        "Sitemap entries retrieved successfully",
                        catalogService.getSitemapEntries()));
    }

    /** Active upload and processing limits (single source of truth for upload size checks). */
    @GetMapping("/limits")
    public ResponseEntity<ApiResponse<ProcessingLimitService.Limits>> limits() {
        return ResponseEntity.ok(
                ApiResponse.success(
                        "Limits retrieved successfully",
                        limitService.limits(securityUtils.getCurrentUserOptional())));
    }
}
