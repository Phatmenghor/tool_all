package com.shadowtools.features.catalog.dto;

import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotEmpty;
import jakarta.validation.constraints.Size;

import java.util.List;
import java.util.UUID;

/** Tool guide content (sections + FAQs) and category groups. Limits match the database columns. */
public final class ToolContentDtos {
    private ToolContentDtos() {}

    public static final int MAX_HTML = 200_000;

    // ── Requests ──

    /** IDs in the desired display order. */
    public record ReorderRequest(
            @NotEmpty(message = "orderedIds is required") @Size(max = 500) List<UUID> orderedIds) {}

    // ── Responses ──

    /** Localized guide sections and frequently asked questions for a tool. */
    public record ToolContentResponse(List<SectionDto> sections, List<FaqItemDto> faqs) {}

    /** A sub-group of a category (GET /public/categories/{slug}/groups). */
    public record GroupResponse(
            UUID id,
            String code,
            String name,
            String slug,
            String icon,
            String description,
            int sortOrder,
            String status,
            int plannedTools) {}

    // ── Shared (request and response) ──

    /** A guide section; also the PUT /admin/tools/{id}/sections body (upsert by sectionKey). */
    public record SectionDto(
            UUID id,
            @NotBlank(message = "sectionKey is required") @Size(max = 80) String sectionKey,
            @Size(max = 40) String sectionType,
            @Size(max = 200) String titleEn,
            @Size(max = 200) String titleKh,
            @Size(max = MAX_HTML) String bodyHtmlEn,
            @Size(max = MAX_HTML) String bodyHtmlKh,
            @Min(0) int sortOrder,
            boolean visible) {}

    /** A FAQ item; also the PUT /admin/tools/{id}/faqs body (upsert by id). */
    public record FaqItemDto(
            UUID id,
            @NotBlank(message = "questionEn is required") @Size(max = 300) String questionEn,
            @Size(max = 300) String questionKh,
            @NotBlank(message = "answerHtmlEn is required") @Size(max = MAX_HTML)
                    String answerHtmlEn,
            @Size(max = MAX_HTML) String answerHtmlKh,
            @Min(0) int sortOrder,
            boolean active) {}
}
