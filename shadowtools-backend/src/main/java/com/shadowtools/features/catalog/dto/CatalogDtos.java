package com.shadowtools.features.catalog.dto;

import com.fasterxml.jackson.databind.JsonNode;
import com.shadowtools.enums.catalog.CategoryStatus;
import com.shadowtools.enums.catalog.ToolStatus;
import com.shadowtools.enums.catalog.ToolTier;
import com.shadowtools.shared.dto.BaseFilterRequest;
import jakarta.validation.constraints.Size;
import lombok.Data;
import lombok.EqualsAndHashCode;

import java.util.List;
import java.util.UUID;

/** Request/response shapes of the catalog feature (records keep the many small DTOs in one place). */
public final class CatalogDtos {
    private CatalogDtos() {}

    public record CategorySummary(UUID id, String code, String name, String slug, String icon, String description, CategoryStatus status,
                                  int plannedTools, int implementedTools, String seoTitle, String seoDescription, String introContent) {}

    public record ToolSummary(UUID id, String code, String name, String slug, String categorySlug, String categoryName, String categoryIcon,
                              String shortDescription, ToolTier tier, boolean premium, ToolStatus status, boolean usable, boolean featured) {}

    public record ToolDetail(ToolSummary tool, JsonNode definition, String limitations, String seoTitle, String seoDescription, String keywords,
                             String canonicalUrl, String version, List<ToolSummary> related) {}

    public record CategoryDetail(CategorySummary category, List<ToolSummary> tools, List<CategorySummary> relatedCategories) {}

    @Data @EqualsAndHashCode(callSuper = true)
    public static class ToolFilterRequest extends BaseFilterRequest {
        private String categorySlug;
        private ToolStatus status;
        private ToolTier tier;
        /** Public endpoints ignore this and only show active tools. */
        private Boolean active;
        private Boolean usableOnly;
    }

    @Data
    public static class ToolAdminUpdate {
        private ToolStatus status;
        private Boolean active;
        private Boolean featured;
        private Boolean premium;
        private ToolTier tier;
        @Size(max = 255) private String seoTitle;
        @Size(max = 400) private String seoDescription;
        @Size(max = 500) private String keywords;
        @Size(max = 1000) private String limitations;
    }

    @Data
    public static class CategoryAdminUpdate {
        private CategoryStatus status;
        @Size(min = 2, max = 120) private String name;
        @Size(max = 1000) private String description;
        @Size(max = 255) private String seoTitle;
        @Size(max = 400) private String seoDescription;
        @Size(max = 4000) private String introContent;
    }

    public record SitemapEntry(String path, String lastModified) {}
}
