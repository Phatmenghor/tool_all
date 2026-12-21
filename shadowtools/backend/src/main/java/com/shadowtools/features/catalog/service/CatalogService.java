package com.shadowtools.features.catalog.service;

import com.shadowtools.features.catalog.dto.CatalogDtos.*;
import com.shadowtools.shared.dto.PaginationResponse;
import java.util.List;
import java.util.UUID;
import java.util.*;

/** Defines public catalog reads and administrator catalog operations. */
public interface CatalogService {

    /** Lists public categories with at least one publicly configured tool. */
    List<CategorySummary> getCategories();

    /** Lists public categories with at least one publicly configured tool. */
    List<CategorySummary> getCategories(String locale);

    /** Lists top-level categories regardless of public visibility. */
    List<CategorySummary> getAllCategoriesForAdmin();

    /** Searches catalog tools, with broader visibility for administrators. */
    PaginationResponse<ToolSummary> searchTools(ToolFilterRequest f, boolean admin);

    /** Searches catalog tools, with broader visibility for administrators. */
    PaginationResponse<ToolSummary> searchTools(ToolFilterRequest f, boolean admin, String locale);

    /** Returns localized public detail for a configured tool. */
    ToolDetail getTool(String slug);

    /** Returns localized public detail for a configured tool. */
    ToolDetail getTool(String slug, String locale);

    /** Returns localized preview detail for a non-deleted tool. */
    ToolDetail getToolForAdmin(String slug, String locale);

    /** Lists popular tools using persisted usage and the requested locale. */
    List<ToolSummary> getPopular(int limit);

    /** Lists popular tools using persisted usage and the requested locale. */
    List<ToolSummary> getPopular(int limit, String locale);

    /** Lists recently created tools in the requested locale. */
    List<ToolSummary> getRecent(int limit);

    /** Lists recently created tools in the requested locale. */
    List<ToolSummary> getRecent(int limit, String locale);

    /** Returns indexable public tool routes and modification dates. */
    List<SitemapEntryResponse> getSitemapEntries();

    PaginationResponse<CategorySummary> searchCategories(CategoryFilterRequest f);

    /** Loads editable English and Khmer metadata. */
    Map<String, ToolTranslationDto> getToolTranslations(UUID toolId);

    /** Lists public categories with at least one publicly configured tool. */
    List<CategorySummary> getCategories(String locale, String search);

    ToolSummary updateTool(UUID id, ToolUpdateRequest u);

    CategorySummary updateCategory(UUID id, CategoryUpdateRequest u);

    CategorySummary createCategory(CategoryCreateRequest r);

    /** Soft-deletes an existing category after checking that it is empty. */
    void deleteCategory(UUID id);

    ToolSummary createTool(ToolCreateRequest r);

    /** Soft-deletes an existing tool and invalidates affected catalog caches. */
    void deleteTool(UUID id);

    /** Updates editable locales and refreshes the catalog caches. */
    void updateToolTranslations(UUID toolId, ToolTranslationsUpdateRequest u);
}
