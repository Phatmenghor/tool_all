package com.shadowtools.features.catalog.dto;

import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotEmpty;
import jakarta.validation.constraints.Size;
import lombok.AllArgsConstructor;
import lombok.Data;
import lombok.NoArgsConstructor;
import lombok.Value;

import java.util.List;
import java.util.UUID;

/** Tool guide content (sections + FAQs) and category groups. Limits match the database columns. */
public final class ToolContentDtos {
    private ToolContentDtos() {}

    public static final int MAX_HTML = 200_000;

    // ── Requests ──

    /** IDs in the desired display order. */
    @Data
    @NoArgsConstructor
    @AllArgsConstructor
    public static class ReorderRequest {
        @NotEmpty(message = "orderedIds is required")
        @Size(max = 500)
        private List<UUID> orderedIds;
    }

    // ── Responses ──

    /** Localized guide sections and frequently asked questions for a tool. */
    @Value
    public static class ToolContentResponse {
        List<SectionDto> sections;
        List<FaqItemDto> faqs;
    }

    /** A sub-group of a category (GET /public/categories/{slug}/groups). */
    @Value
    public static class GroupResponse {
        UUID id;
        String code;
        String name;
        String slug;
        String icon;
        String description;
        int sortOrder;
        String status;
        int plannedTools;
    }

    // ── Shared (request and response) ──

    /** A guide section; also the PUT /admin/tools/{id}/sections body (upsert by sectionKey). */
    @Data
    @NoArgsConstructor
    @AllArgsConstructor
    public static class SectionDto {
        private UUID id;

        @NotBlank(message = "sectionKey is required")
        @Size(max = 80)
        private String sectionKey;

        @Size(max = 40)
        private String sectionType;

        @Size(max = 200)
        private String titleEn;

        @Size(max = 200)
        private String titleKh;

        @Size(max = MAX_HTML)
        private String bodyHtmlEn;

        @Size(max = MAX_HTML)
        private String bodyHtmlKh;

        @Min(0)
        private int sortOrder;

        private boolean visible;

        public boolean getVisible() {
            return visible;
        }
    }

    /** A FAQ item; also the PUT /admin/tools/{id}/faqs body (upsert by id). */
    @Data
    @NoArgsConstructor
    @AllArgsConstructor
    public static class FaqItemDto {
        private UUID id;

        @NotBlank(message = "questionEn is required")
        @Size(max = 300)
        private String questionEn;

        @Size(max = 300)
        private String questionKh;

        @NotBlank(message = "answerHtmlEn is required")
        @Size(max = MAX_HTML)
        private String answerHtmlEn;

        @Size(max = MAX_HTML)
        private String answerHtmlKh;

        @Min(0)
        private int sortOrder;

        private boolean active;

        public boolean getActive() {
            return active;
        }
    }
}
