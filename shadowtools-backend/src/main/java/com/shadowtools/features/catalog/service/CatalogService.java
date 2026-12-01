package com.shadowtools.features.catalog.service;

import com.shadowtools.features.catalog.dto.CatalogDtos.*;
import com.shadowtools.shared.dto.PaginationResponse;

import java.util.List;
import java.util.UUID;

public interface CatalogService {
    List<CategorySummary> getCategories();
    PaginationResponse<ToolSummary> searchTools(ToolFilterRequest filter, boolean admin);
    ToolDetail getTool(String slug);
    List<ToolSummary> getPopular(int limit);
    List<ToolSummary> getRecent(int limit);
    List<ToolSummary> getFeatured(int limit);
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
