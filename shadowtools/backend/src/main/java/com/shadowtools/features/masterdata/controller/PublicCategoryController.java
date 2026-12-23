package com.shadowtools.features.masterdata.controller;

import com.shadowtools.features.masterdata.dto.filter.CategoryNodeQuery;
import com.shadowtools.features.masterdata.dto.filter.CategoryQuery;
import com.shadowtools.features.masterdata.dto.response.CategoryNodeResponse;
import com.shadowtools.features.masterdata.dto.response.CategoryRedirectResponse;
import com.shadowtools.features.masterdata.dto.response.CategorySummary;
import com.shadowtools.features.masterdata.dto.response.SitemapEntryResponse;
import com.shadowtools.features.masterdata.dto.response.ToolDetail;
import com.shadowtools.features.masterdata.dto.filter.ToolFilterRequest;
import com.shadowtools.features.masterdata.dto.response.ToolSummary;
import com.shadowtools.features.masterdata.dto.filter.TopToolsQuery;
import com.shadowtools.features.masterdata.service.CategoryService;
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
 * Public category reads. Category calls and the tool search take a JSON body; the language comes
 * from {@code Accept-Language} or {@code ?locale=}.
 */
@RestController
@RequestMapping("/api/v1/public")
@RequiredArgsConstructor
@Validated
public class PublicCategoryController {

    private static final String ACCEPT_LANGUAGE = "Accept-Language";

    private final CategoryService categoryService;

    /** The whole active tree (categories, subcategories, groups) with counts. */
    @PostMapping("/categories/tree")
    public ResponseEntity<ApiResponse<List<CategorySummary>>> tree(
            @Valid @ModelAttribute LocaleQuery locale,
            @RequestHeader(value = ACCEPT_LANGUAGE, required = false) String acceptLang) {
        return ResponseEntity.ok(
                ApiResponse.success(
                        "Category tree retrieved successfully",
                        categoryService.getTree(locale.locale(acceptLang))));
    }

    /** Flat list of active nodes; optional level, parent, featured and search filters. */
    @PostMapping("/categories/list")
    public ResponseEntity<ApiResponse<List<CategorySummary>>> categories(
            @Valid @RequestBody(required = false) CategoryQuery query,
            @Valid @ModelAttribute LocaleQuery locale,
            @RequestHeader(value = ACCEPT_LANGUAGE, required = false) String acceptLang) {
        return ResponseEntity.ok(
                ApiResponse.success(
                        "Categories retrieved successfully",
                        categoryService.listCategories(
                                query == null ? new CategoryQuery() : query,
                                locale.locale(acceptLang))));
    }

    /** One node page: breadcrumbs, children, paged tools, featured, popular and related. */
    @PostMapping("/categories/node")
    public ResponseEntity<ApiResponse<CategoryNodeResponse>> node(
            @Valid @RequestBody CategoryNodeQuery query,
            @Valid @ModelAttribute LocaleQuery locale,
            @RequestHeader(value = ACCEPT_LANGUAGE, required = false) String acceptLang) {
        return ResponseEntity.ok(
                ApiResponse.success(
                        "Category retrieved successfully",
                        categoryService.getNode(query, locale.locale(acceptLang))));
    }

    /** Old top-level category slugs and the node paths that replaced them. */
    @PostMapping("/categories/redirects")
    public ResponseEntity<ApiResponse<List<CategoryRedirectResponse>>> redirects() {
        return ResponseEntity.ok(
                ApiResponse.success(
                        "Category redirects retrieved successfully",
                        categoryService.getRedirects()));
    }

    @PostMapping("/tools/all")
    public ResponseEntity<ApiResponse<PaginationResponse<ToolSummary>>> tools(
            @Valid @RequestBody ToolFilterRequest filter,
            @Valid @ModelAttribute LocaleQuery locale,
            @RequestHeader(value = ACCEPT_LANGUAGE, required = false) String acceptLang) {
        return ResponseEntity.ok(
                ApiResponse.success(
                        "Tools retrieved successfully",
                        categoryService.searchTools(filter, false, locale.locale(acceptLang))));
    }

    @GetMapping("/tools/popular")
    public ResponseEntity<ApiResponse<List<ToolSummary>>> popular(
            @Valid @ModelAttribute TopToolsQuery query,
            @RequestHeader(value = ACCEPT_LANGUAGE, required = false) String acceptLang) {
        return ResponseEntity.ok(
                ApiResponse.success(
                        "Popular tools retrieved successfully",
                        categoryService.getPopular(query.getLimit(), query.locale(acceptLang))));
    }

    @GetMapping("/tools/recent")
    public ResponseEntity<ApiResponse<List<ToolSummary>>> recent(
            @Valid @ModelAttribute TopToolsQuery query,
            @RequestHeader(value = ACCEPT_LANGUAGE, required = false) String acceptLang) {
        return ResponseEntity.ok(
                ApiResponse.success(
                        "Recent tools retrieved successfully",
                        categoryService.getRecent(query.getLimit(), query.locale(acceptLang))));
    }

    @GetMapping("/tools/{slug}")
    public ResponseEntity<ApiResponse<ToolDetail>> tool(
            @PathVariable @NotBlank @Pattern(regexp = "^[a-z0-9-]+$") @Size(max = 100) String slug,
            @Valid @ModelAttribute LocaleQuery locale,
            @RequestHeader(value = ACCEPT_LANGUAGE, required = false) String acceptLang) {
        return ResponseEntity.ok(
                ApiResponse.success(
                        "Tool retrieved successfully",
                        categoryService.getTool(slug, locale.locale(acceptLang))));
    }

    /** Paths of every indexable page (used by the front end to render sitemap.xml). */
    @GetMapping("/sitemap")
    public ResponseEntity<ApiResponse<List<SitemapEntryResponse>>> sitemap() {
        return ResponseEntity.ok(
                ApiResponse.success(
                        "Sitemap entries retrieved successfully",
                        categoryService.getSitemapEntries()));
    }
}
