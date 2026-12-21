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
import lombok.AllArgsConstructor;
import lombok.Data;
import lombok.EqualsAndHashCode;
import lombok.NoArgsConstructor;
import lombok.Value;

import java.time.LocalDateTime;
import java.util.List;
import java.util.Map;
import java.util.UUID;

/**
 * Request/response shapes of the catalog feature (records keep the many small DTOs in one place).
 */
public final class CatalogDtos {

    public static final int MIN_HIGHLIGHTED_TOOLS = 1;
    public static final int MAX_HIGHLIGHTED_TOOLS = 50;
    private static final int DEFAULT_HIGHLIGHTED_TOOLS = 8;
    private static final int MIN_NAME_LENGTH = 2;
    private static final int MAX_TOOL_NAME_LENGTH = 160;
    private static final int MAX_CATEGORY_NAME_LENGTH = 120;
    private static final int MAX_TOOL_SLUG_LENGTH = 100;
    private static final int MAX_CATEGORY_SLUG_LENGTH = 80;
    private static final int MAX_ICON_LENGTH = 40;
    private static final int MAX_STRATEGY_LENGTH = 40;
    private static final int MAX_SHORT_DESCRIPTION_LENGTH = 500;
    private static final int MAX_CATEGORY_DESCRIPTION_LENGTH = 1000;
    private static final int MAX_SEO_TITLE_LENGTH = 255;
    private static final int MAX_SEO_DESCRIPTION_LENGTH = 400;
    private static final int MAX_INTRO_LENGTH = 4000;
    private static final String EDITABLE_SLUG_PATTERN = "^[a-z0-9]+(-[a-z0-9]+)*$";
    private static final String EDITABLE_SLUG_MESSAGE =
            "Slug: lowercase letters, digits and dashes";
    private static final String SLUG_FILTER_PATTERN = "^[a-z0-9-]*$";
    private static final String INVALID_SLUG = "Invalid slug";

    private CatalogDtos() {}

    // ── Requests ──

    /** PUT /admin/tools/{id}/translations body. */
    @Data
    @NoArgsConstructor
    @AllArgsConstructor
    public static class ToolTranslationsUpdateRequest {
        @jakarta.validation.Valid private ToolTranslationDto en;
        @jakarta.validation.Valid private ToolTranslationDto kh;
    }

    /** Editable catalog fields for an existing tool. */
    @Data
    public static class ToolUpdateRequest {
        private UUID categoryId;

        @Size(min = MIN_NAME_LENGTH, max = MAX_TOOL_NAME_LENGTH)
        private String name;

        @Size(max = MAX_TOOL_SLUG_LENGTH)
        @Pattern(regexp = EDITABLE_SLUG_PATTERN, message = EDITABLE_SLUG_MESSAGE)
        private String slug;

        @Size(max = MAX_SHORT_DESCRIPTION_LENGTH)
        private String shortDescription;

        private ToolStatus status;
    }

    /** Editable catalog fields for an existing category. */
    @Data
    public static class CategoryUpdateRequest {
        private CategoryStatus status;

        @Size(min = MIN_NAME_LENGTH, max = MAX_CATEGORY_NAME_LENGTH)
        private String name;

        @Size(max = MAX_CATEGORY_SLUG_LENGTH)
        @Pattern(regexp = EDITABLE_SLUG_PATTERN, message = EDITABLE_SLUG_MESSAGE)
        private String slug;

        @Size(max = MAX_ICON_LENGTH)
        private String icon;

        @Size(max = MAX_CATEGORY_DESCRIPTION_LENGTH)
        private String description;

        @Size(max = MAX_SEO_TITLE_LENGTH)
        private String seoTitle;

        @Size(max = MAX_SEO_DESCRIPTION_LENGTH)
        private String seoDescription;

        @Size(max = MAX_INTRO_LENGTH)
        private String introContent;
    }

    /** Metadata required to create a catalog category. */
    @Data
    public static class CategoryCreateRequest {
        @NotBlank
        @Size(min = MIN_NAME_LENGTH, max = MAX_CATEGORY_NAME_LENGTH)
        private String name;

        @NotBlank
        @Size(max = MAX_CATEGORY_SLUG_LENGTH)
        @Pattern(regexp = EDITABLE_SLUG_PATTERN, message = EDITABLE_SLUG_MESSAGE)
        private String slug;

        @Size(max = MAX_ICON_LENGTH)
        private String icon;

        @Size(max = MAX_CATEGORY_DESCRIPTION_LENGTH)
        private String description;

        private CategoryStatus status = CategoryStatus.PLANNED;

        @Size(max = MAX_SEO_TITLE_LENGTH)
        private String seoTitle;

        @Size(max = MAX_SEO_DESCRIPTION_LENGTH)
        private String seoDescription;

        @Size(max = MAX_INTRO_LENGTH)
        private String introContent;
    }

    /** Metadata required to create a planned tool in a category. */
    @Data
    public static class ToolCreateRequest {
        @NotNull private UUID categoryId;

        @NotBlank
        @Size(min = MIN_NAME_LENGTH, max = MAX_TOOL_NAME_LENGTH)
        private String name;

        @NotBlank
        @Size(max = MAX_TOOL_SLUG_LENGTH)
        @Pattern(regexp = EDITABLE_SLUG_PATTERN, message = EDITABLE_SLUG_MESSAGE)
        private String slug;

        @Size(max = MAX_SHORT_DESCRIPTION_LENGTH)
        private String shortDescription;
    }

    // ── Filters (list / search / query) ──

    /** Filters and pagination for tool listings. */
    @Data
    @EqualsAndHashCode(callSuper = true)
    public static class ToolFilterRequest extends BaseFilterRequest {
        @Size(max = MAX_TOOL_SLUG_LENGTH)
        @Pattern(regexp = SLUG_FILTER_PATTERN, message = INVALID_SLUG)
        private String categorySlug;

        @Size(max = MAX_TOOL_SLUG_LENGTH)
        @Pattern(regexp = SLUG_FILTER_PATTERN, message = INVALID_SLUG)
        private String groupSlug;

        private ToolStatus status;

        @Size(max = MAX_STRATEGY_LENGTH)
        @Pattern(regexp = "^[A-Za-z_]*$", message = "Invalid code")
        private String strategy;

        /** Public endpoints ignore this and only show active tools. */
        private Boolean active;

        private Boolean usableOnly;
    }

    /** Filters and pagination for category listings. */
    @EqualsAndHashCode(callSuper = true)
    @Data
    public static class CategoryFilterRequest extends BaseFilterRequest {
        private CategoryStatus status;
    }

    /** GET /public/categories query. */
    @EqualsAndHashCode(callSuper = true)
    @Data
    public static class CategoryQuery extends LocaleQuery {
        @Size(max = 60)
        private String search;
    }

    /** GET /public/tools/popular and /recent query. */
    @EqualsAndHashCode(callSuper = true)
    @Data
    public static class TopToolsQuery extends LocaleQuery {
        @Min(MIN_HIGHLIGHTED_TOOLS)
        @Max(MAX_HIGHLIGHTED_TOOLS)
        private int limit = DEFAULT_HIGHLIGHTED_TOOLS;
    }

    // ── Responses ──

    /** Audit fields are only filled for admin responses (they are omitted from public JSON). */
    @JsonInclude(JsonInclude.Include.NON_NULL)
    @Value
    public static class CategorySummary {
        UUID id;
        String code;
        String name;
        String slug;
        String icon;
        String description;
        CategoryStatus status;
        int plannedTools;
        int implementedTools;
        String seoTitle;
        String seoDescription;
        String introContent;
        LocalDateTime createdAt;
        LocalDateTime updatedAt;
        String createdBy;
        String updatedBy;
    }

    /** Tool metadata returned in listings. */
    @JsonInclude(JsonInclude.Include.NON_NULL)
    @Value
    public static class ToolSummary {
        UUID id;
        String code;
        String name;
        String slug;
        String categorySlug;
        String categoryName;
        String categoryIcon;
        String shortDescription;
        String strategy;
        String engineCode;
        ToolStatus status;
        boolean usable;
        LocalDateTime createdAt;
        LocalDateTime updatedAt;
        String createdBy;
        String updatedBy;

        public boolean getUsable() {
            return usable;
        }
    }

    /** Full tool metadata, options and related tools. */
    @Value
    public static class ToolDetail {
        ToolSummary tool;
        JsonNode definition;
        String limitations;
        String seoTitle;
        String seoDescription;
        String keywords;
        String canonicalUrl;
        String version;
        String presetOfSlug;
        JsonNode presetOptions;
        List<ToolSummary> related;
    }

    /**
     * Staff preview: the customer detail + ALL content (hidden items too), both locales' header
     * texts and honest availability flags.
     */
    @Value
    public static class AdminToolPreviewResponse {
        ToolDetail detail;
        boolean engineAvailable;
        boolean publiclyVisible;
        String effectiveEngineCode;
        String effectiveStrategy;
        com.shadowtools.features.catalog.dto.ToolContentDtos.ToolContentResponse content;
        Map<String, ToolTranslationDto> translations;

        public boolean getPubliclyVisible() {
            return publiclyVisible;
        }

        public boolean getEngineAvailable() {
            return engineAvailable;
        }
    }

    /** Public tool path and its last modification date. */
    @Value
    public static class SitemapEntryResponse {
        String path;
        String lastModified;
    }

    // ── Shared (request and response) ──

    /** One locale's editable header + SEO texts (tool_translations). */
    @Data
    @NoArgsConstructor
    @AllArgsConstructor
    public static class ToolTranslationDto {
        @Size(max = MAX_TOOL_NAME_LENGTH)
        private String name;

        @Size(max = MAX_SHORT_DESCRIPTION_LENGTH)
        private String shortDescription;

        @Size(max = MAX_SEO_TITLE_LENGTH)
        private String seoTitle;

        @Size(max = MAX_SEO_DESCRIPTION_LENGTH)
        private String seoDescription;
    }
}
