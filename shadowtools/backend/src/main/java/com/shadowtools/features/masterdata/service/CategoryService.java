package com.shadowtools.features.masterdata.service;

import com.shadowtools.features.masterdata.dto.filter.CategoryFilterRequest;
import com.shadowtools.features.masterdata.dto.filter.CategoryNodeQuery;
import com.shadowtools.features.masterdata.dto.filter.CategoryQuery;
import com.shadowtools.features.masterdata.dto.filter.CategoryToolsQuery;
import com.shadowtools.features.masterdata.dto.filter.ToolFilterRequest;
import com.shadowtools.features.masterdata.dto.request.CategoryCreateRequest;
import com.shadowtools.features.masterdata.dto.request.CategoryMoveRequest;
import com.shadowtools.features.masterdata.dto.request.CategoryReorderRequest;
import com.shadowtools.features.masterdata.dto.request.CategoryUpdateRequest;
import com.shadowtools.features.masterdata.dto.request.ToolCreateRequest;
import com.shadowtools.features.masterdata.dto.request.ToolLinkRequest;
import com.shadowtools.features.masterdata.dto.request.ToolMoveRequest;
import com.shadowtools.features.masterdata.dto.request.ToolTranslationsUpdateRequest;
import com.shadowtools.features.masterdata.dto.request.ToolUpdateRequest;
import com.shadowtools.features.masterdata.dto.response.CategoryDetailResponse;
import com.shadowtools.features.masterdata.dto.response.CategoryNodeResponse;
import com.shadowtools.features.masterdata.dto.response.CategoryRedirectResponse;
import com.shadowtools.features.masterdata.dto.response.CategorySummary;
import com.shadowtools.features.masterdata.dto.response.SitemapEntryResponse;
import com.shadowtools.features.masterdata.dto.response.ToolDetail;
import com.shadowtools.features.masterdata.dto.response.ToolLinksResponse;
import com.shadowtools.features.masterdata.dto.response.ToolSummary;
import com.shadowtools.features.masterdata.dto.response.ToolTranslationDto;
import com.shadowtools.shared.dto.PaginationResponse;
import java.util.List;
import java.util.Map;
import java.util.UUID;

/** Defines public category reads and administrator category and tool operations. */
public interface CategoryService {

    // ───────────── public ─────────────

    /** The whole active tree (categories, subcategories, groups) with counts. */
    List<CategorySummary> getTree(String locale);

    /** Flat list of active nodes, optionally filtered. */
    List<CategorySummary> listCategories(CategoryQuery query, String locale);

    /** A node page: breadcrumbs, children, paged tools, featured, popular and related. */
    CategoryNodeResponse getNode(CategoryNodeQuery query, String locale);

    /** Old top-level category slugs and where they went. */
    List<CategoryRedirectResponse> getRedirects();

    /** Searches tools, with broader visibility for administrators. */
    PaginationResponse<ToolSummary> searchTools(ToolFilterRequest f, boolean admin);

    PaginationResponse<ToolSummary> searchTools(ToolFilterRequest f, boolean admin, String locale);

    ToolDetail getTool(String slug);

    ToolDetail getTool(String slug, String locale);

    /** Returns localized preview detail for a non-deleted tool. */
    ToolDetail getToolForAdmin(String slug, String locale);

    List<ToolSummary> getPopular(int limit);

    List<ToolSummary> getPopular(int limit, String locale);

    List<ToolSummary> getRecent(int limit);

    List<ToolSummary> getRecent(int limit, String locale);

    /** Indexable public tool and category routes with modification dates. */
    List<SitemapEntryResponse> getSitemapEntries();

    // ───────────── admin: nodes ─────────────

    /** The whole tree, every status, with counts. */
    List<CategorySummary> getAdminTree();

    PaginationResponse<CategorySummary> searchCategories(CategoryFilterRequest f);

    CategoryDetailResponse getCategoryById(UUID id);

    CategorySummary createCategory(CategoryCreateRequest r);

    CategorySummary updateCategory(CategoryUpdateRequest u);

    /** Soft-deletes an empty node (no children, tools or links). */
    void deleteCategory(UUID id);

    List<CategorySummary> reorderCategories(CategoryReorderRequest r);

    CategorySummary moveCategory(CategoryMoveRequest r);

    // ───────────── admin: tool placement ─────────────

    ToolSummary moveTool(ToolMoveRequest r);

    ToolLinksResponse linkTool(ToolLinkRequest r);

    ToolLinksResponse unlinkTool(ToolLinkRequest r);

    PaginationResponse<ToolSummary> searchNodeTools(CategoryToolsQuery q);

    // ───────────── admin: tools ─────────────

    ToolSummary getToolById(UUID id);

    Map<String, ToolTranslationDto> getToolTranslations(UUID toolId);

    ToolSummary updateTool(UUID id, ToolUpdateRequest u);

    ToolSummary createTool(ToolCreateRequest r);

    /** Soft-deletes an existing tool and invalidates affected caches. */
    void deleteTool(UUID id);

    void updateToolTranslations(UUID toolId, ToolTranslationsUpdateRequest u);
}
