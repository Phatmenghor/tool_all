package com.shadowtools.features.catalog.service;

import com.shadowtools.features.catalog.dto.CatalogDtos.*;
import com.shadowtools.shared.dto.PaginationResponse;

import java.util.List;
import java.util.UUID;

public interface CatalogService {
    List<CategorySummary> getCategories();
    List<CategorySummary> getCategories(String locale);

    PaginationResponse<ToolSummary> searchTools(ToolFilterRequest filter, boolean admin);
    PaginationResponse<ToolSummary> searchTools(ToolFilterRequest filter, boolean admin, String locale);

    ToolDetail getTool(String slug);
    ToolDetail getTool(String slug, String locale);

    /** Admin-only: any non-deleted tool by slug, regardless of status / published / enabled / engine. Never cached, never public. */
    ToolDetail getToolForAdmin(String slug, String locale);
    /** Admin: both locales' editable texts ("en" falls back to the tool's own fields, "kh" to empty). */
    java.util.Map<String, ToolTranslationDto> getToolTranslations(UUID toolId);
    void updateToolTranslations(UUID toolId, ToolTranslationsUpdate update);
    /** Admin: replaces definition_json (validated object, size-limited). */
    void updateToolDefinition(UUID toolId, com.fasterxml.jackson.databind.JsonNode definition);

    List<ToolSummary> getPopular(int limit);
    List<ToolSummary> getPopular(int limit, String locale);

    List<ToolSummary> getRecent(int limit);
    List<ToolSummary> getRecent(int limit, String locale);

    List<SitemapEntry> getSitemapEntries();

    // admin
    ToolSummary updateTool(UUID id, ToolAdminUpdate update);
    CategorySummary updateCategory(UUID id, CategoryAdminUpdate update);
    List<CategorySummary> getAllCategoriesForAdmin();
    PaginationResponse<CategorySummary> searchCategories(CategoryFilterRequest filter);
    CategorySummary createCategory(CategoryCreate create);
    void deleteCategory(UUID id);
    ToolSummary createTool(ToolCreate create);
    void deleteTool(UUID id);
}
