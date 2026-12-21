package com.shadowtools.features.catalog.dto;

import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.Max;
import com.shadowtools.shared.dto.LocaleQuery;
import com.fasterxml.jackson.databind.JsonNode;
import com.shadowtools.enums.CategoryStatus;
import com.shadowtools.enums.ToolStatus;
import com.shadowtools.shared.dto.BaseFilterRequest;
import com.fasterxml.jackson.annotation.JsonInclude;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;
import lombok.Data;
import lombok.EqualsAndHashCode;

import java.time.LocalDateTime;
import java.util.List;
import java.util.Map;
import java.util.UUID;

/** Request/response shapes of the catalog feature (records keep the many small DTOs in one place). */
public final class CatalogDtos {
    private CatalogDtos() {}

    // ── Requests ──

    /** PUT /admin/tools/{id}/translations body. */
    public record ToolTranslationsUpdateRequest(@jakarta.validation.Valid ToolTranslationDto en, @jakarta.validation.Valid ToolTranslationDto kh) {}

    @Data
    public static class ToolUpdateRequest {
        private UUID categoryId;
        @Size(min = 2, max = 160) private String name;
        @Size(max = 100) @Pattern(regexp = "^[a-z0-9]+(-[a-z0-9]+)*$", message = "Slug: lowercase letters, digits and dashes") private String slug;
        @Size(max = 500) private String shortDescription;
        private ToolStatus status;
    }

    @Data
    public static class CategoryUpdateRequest {
        private CategoryStatus status;
        @Size(min = 2, max = 120) private String name;
        @Size(max = 80) @Pattern(regexp = "^[a-z0-9]+(-[a-z0-9]+)*$", message = "Slug: lowercase letters, digits and dashes") private String slug;
        @Size(max = 40) private String icon;
        @Size(max = 1000) private String description;
        @Size(max = 255) private String seoTitle;
        @Size(max = 400) private String seoDescription;
        @Size(max = 4000) private String introContent;
    }

    @Data
    public static class CategoryCreateRequest {
        @NotBlank @Size(min = 2, max = 120) private String name;
        @NotBlank @Size(max = 80) @Pattern(regexp = "^[a-z0-9]+(-[a-z0-9]+)*$", message = "Slug: lowercase letters, digits and dashes") private String slug;
        @Size(max = 40) private String icon;
        @Size(max = 1000) private String description;
        private CategoryStatus status = CategoryStatus.PLANNED;
        @Size(max = 255) private String seoTitle;
        @Size(max = 400) private String seoDescription;
        @Size(max = 4000) private String introContent;
    }

    @Data
    public static class ToolCreateRequest {
        @NotNull private UUID categoryId;
        @NotBlank @Size(min = 2, max = 160) private String name;
        @NotBlank @Size(max = 100) @Pattern(regexp = "^[a-z0-9]+(-[a-z0-9]+)*$", message = "Slug: lowercase letters, digits and dashes") private String slug;
        @Size(max = 500) private String shortDescription;
    }

    // ── Filters (list / search / query) ──

    @Data @EqualsAndHashCode(callSuper = true)
    public static class ToolFilterRequest extends BaseFilterRequest {
        @Size(max = 100) @Pattern(regexp = "^[a-z0-9-]*$", message = "Invalid slug") private String categorySlug;
        @Size(max = 100) @Pattern(regexp = "^[a-z0-9-]*$", message = "Invalid slug") private String groupSlug;
        private ToolStatus status;
        @Size(max = 40) @Pattern(regexp = "^[A-Za-z_]*$", message = "Invalid code") private String strategy;
        /** Public endpoints ignore this and only show active tools. */
        private Boolean active;
        private Boolean usableOnly;
    }

    @EqualsAndHashCode(callSuper = true)
    @Data
    public static class CategoryFilterRequest extends BaseFilterRequest {
        private CategoryStatus status;
    }

    /** GET /public/categories query. */
    @EqualsAndHashCode(callSuper = true)
    @Data
    public static class CategoryQuery extends LocaleQuery {
        @Size(max = 60) private String search;
    }

    /** GET /public/tools/popular and /recent query. */
    @EqualsAndHashCode(callSuper = true)
    @Data
    public static class TopToolsQuery extends LocaleQuery {
        @Min(1) @Max(50) private int limit = 8;
    }

    // ── Responses ──

    /** Audit fields are only filled for admin responses (they are omitted from public JSON). */
    @JsonInclude(JsonInclude.Include.NON_NULL)
    public record CategorySummary(UUID id, String code, String name, String slug, String icon, String description, CategoryStatus status,
                                  int plannedTools, int implementedTools, String seoTitle, String seoDescription, String introContent,
                                  LocalDateTime createdAt, LocalDateTime updatedAt, String createdBy, String updatedBy) {}

    @JsonInclude(JsonInclude.Include.NON_NULL)
    public record ToolSummary(UUID id, String code, String name, String slug, String categorySlug, String categoryName, String categoryIcon,
                              String shortDescription, String strategy, String engineCode,
                              ToolStatus status, boolean usable,
                              LocalDateTime createdAt, LocalDateTime updatedAt, String createdBy, String updatedBy) {}

    public record ToolDetail(ToolSummary tool, JsonNode definition, String limitations, String seoTitle, String seoDescription, String keywords,
                             String canonicalUrl, String version, String presetOfSlug, JsonNode presetOptions, List<ToolSummary> related) {}

    /** Staff preview: the customer detail + ALL content (hidden items too), both locales' header texts and honest availability flags. */
    public record AdminToolPreviewResponse(ToolDetail detail, boolean engineAvailable, boolean publiclyVisible,
                                           String effectiveEngineCode, String effectiveStrategy,
                                           com.shadowtools.features.catalog.dto.ToolContentDtos.ToolContentResponse content,
                                           Map<String, ToolTranslationDto> translations) {}

    public record SitemapEntryResponse(String path, String lastModified) {}

    // ── Shared (request and response) ──

    /** One locale's editable header + SEO texts (tool_translations). */
    public record ToolTranslationDto(
            @Size(max = 160) String name,
            @Size(max = 500) String shortDescription,
            @Size(max = 255) String seoTitle,
            @Size(max = 400) String seoDescription
    ) {}
}
