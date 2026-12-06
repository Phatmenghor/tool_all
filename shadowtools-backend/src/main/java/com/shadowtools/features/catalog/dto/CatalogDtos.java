package com.shadowtools.features.catalog.dto;

import com.fasterxml.jackson.databind.JsonNode;
import com.shadowtools.enums.catalog.CategoryStatus;
import com.shadowtools.enums.catalog.ToolStatus;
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

    /** One locale's editable tool texts (tool_translations). */
    public record ToolTranslationDto(@Size(max = 160) String name, @Size(max = 500) String shortDescription, @Size(max = 2000) String description,
                                     @Size(max = 255) String seoTitle, @Size(max = 400) String seoDescription, @Size(max = 500) String keywords,
                                     @Size(max = 1000) String limitations) {}

    /** PUT /admin/tools/{id}/translations body. */
    public record ToolTranslationsUpdate(@jakarta.validation.Valid ToolTranslationDto en, @jakarta.validation.Valid ToolTranslationDto kh) {}

    /** PUT /admin/tools/{id}/definition body: the structured definition (files, options, workspace, output, ...). */
    public record ToolDefinitionUpdate(@jakarta.validation.constraints.NotNull JsonNode definition) {}

    /** Staff preview: the customer detail + ALL content (hidden items too), both locales' texts and honest availability flags. */
    public record AdminToolPreviewResponse(ToolDetail detail, boolean engineAvailable, boolean publiclyVisible,
                                           String effectiveEngineCode, String effectiveStrategy,
                                           com.shadowtools.features.catalog.service.ToolContentService.ToolContentDto content,
                                           Map<String, ToolTranslationDto> translations,
                                           boolean published, boolean enabled, boolean active) {}


    @Data @EqualsAndHashCode(callSuper = true)
    public static class ToolFilterRequest extends BaseFilterRequest {
        private String categorySlug;
        private String groupSlug;
        private ToolStatus status;
        /** Public endpoints ignore this and only show active tools. */
        private Boolean active;
        private Boolean usableOnly;
    }

    @Data
    public static class ToolAdminUpdate {
        private UUID categoryId;
        @Size(min = 2, max = 160) private String name;
        @Size(max = 100) @Pattern(regexp = "^[a-z0-9]+(-[a-z0-9]+)*$", message = "Slug: lowercase letters, digits and dashes") private String slug;
        @Size(max = 500) private String shortDescription;
        private ToolStatus status;
        @Size(max = 30) private String strategy;
        @Size(max = 80) private String engineCode;
        @Size(max = 1000) private String limitations;
        @Size(max = 20) private String versionLabel;
        private Boolean published;
        private Boolean enabled;
        private Boolean active;
    }

    @Data
    public static class CategoryAdminUpdate {
        private CategoryStatus status;
        @Size(min = 2, max = 120) private String name;
        @Size(max = 80) @Pattern(regexp = "^[a-z0-9]+(-[a-z0-9]+)*$", message = "Slug: lowercase letters, digits and dashes") private String slug;
        @Size(max = 40) private String icon;
        @Size(max = 1000) private String description;
        @Size(max = 255) private String seoTitle;
        @Size(max = 400) private String seoDescription;
        @Size(max = 4000) private String introContent;
    }

    @EqualsAndHashCode(callSuper = true)
    @Data
    public static class CategoryFilterRequest extends BaseFilterRequest {
        private CategoryStatus status;
    }

    @Data
    public static class CategoryCreate {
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
    public static class ToolCreate {
        @NotNull private UUID categoryId;
        @NotBlank @Size(min = 2, max = 160) private String name;
        @NotBlank @Size(max = 100) @Pattern(regexp = "^[a-z0-9]+(-[a-z0-9]+)*$", message = "Slug: lowercase letters, digits and dashes") private String slug;
        @Size(max = 500) private String shortDescription;
        private ToolStatus status;
        @Size(max = 30) private String strategy;
        @Size(max = 80) private String engineCode;
        @Size(max = 1000) private String limitations;
        @Size(max = 20) private String versionLabel;
        private Boolean published;
        private Boolean enabled;
        private Boolean active;
        @jakarta.validation.Valid private ToolTranslationsUpdate translations;
        private JsonNode definition;
        private List<com.shadowtools.features.catalog.service.ToolContentService.SectionDto> sections;
        private List<com.shadowtools.features.catalog.service.ToolContentService.FaqItemDto> faqs;
    }

    public record SitemapEntry(String path, String lastModified) {}
}
