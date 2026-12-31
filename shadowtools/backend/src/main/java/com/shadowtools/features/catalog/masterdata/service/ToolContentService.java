package com.shadowtools.features.catalog.masterdata.service;

import com.shadowtools.features.catalog.masterdata.dto.response.FaqItemDto;
import com.shadowtools.features.catalog.masterdata.dto.response.SectionDto;
import com.shadowtools.features.catalog.masterdata.dto.response.ToolContentResponse;
import java.util.List;
import java.util.UUID;

/**
 * Manages rich HTML content sections and FAQs for tools, enforcing allow-list sanitization both on
 * save AND again on render.
 */
public interface ToolContentService {

    /** Returns the visible guide and FAQ entries of a public tool. */
    ToolContentResponse getPublicContent(String slug);

    /**
     * Staff preview: ALL sections + FAQs for any non-deleted tool, even when it is not public yet.
     */
    ToolContentResponse getPreviewContent(String slug);

    SectionDto saveSection(UUID toolId, SectionDto input);

    void deleteSection(UUID toolId, UUID sectionId);

    /** Updates section positions using the supplied ordered IDs. */
    void reorderSections(UUID toolId, List<UUID> orderedIds);

    FaqItemDto saveFaq(UUID toolId, FaqItemDto input);

    void deleteFaq(UUID toolId, UUID faqId);

    /** Updates FAQ positions using the supplied ordered IDs. */
    void reorderFaqs(UUID toolId, List<UUID> orderedIds);
}
