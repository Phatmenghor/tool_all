package com.shadowtools.features.catalog.service;

import com.shadowtools.features.catalog.mapper.ToolContentMapper;
import com.shadowtools.exception.BusinessException;
import com.shadowtools.features.catalog.dto.ToolContentDtos.FaqItemDto;
import com.shadowtools.features.catalog.dto.ToolContentDtos.GroupResponse;
import com.shadowtools.features.catalog.dto.ToolContentDtos.SectionDto;
import com.shadowtools.features.catalog.dto.ToolContentDtos.ToolContentResponse;
import com.shadowtools.features.catalog.models.ToolCategory;
import com.shadowtools.features.admin.service.AuditLogService;
import com.shadowtools.features.catalog.models.ToolContentSection;
import com.shadowtools.features.catalog.models.ToolDefinition;
import com.shadowtools.features.catalog.models.ToolFaq;
import com.shadowtools.features.catalog.repository.ToolCategoryRepository;
import com.shadowtools.features.catalog.repository.ToolContentSectionRepository;
import com.shadowtools.features.catalog.repository.ToolDefinitionRepository;
import com.shadowtools.features.catalog.repository.ToolFaqRepository;
import com.shadowtools.security.SecurityUtils;
import com.shadowtools.shared.security.HtmlSanitizerService;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import java.util.HashSet;
import java.util.List;
import java.util.Set;
import java.util.UUID;

/**
 * Manages rich HTML content sections and FAQs for tools, enforcing allow-list sanitization
 * both on save AND again on render, with audit logging on all admin mutations.
 */
public interface ToolContentService {

    /** Sub-groups of a category, in display order; an unknown slug gives an empty list. */
    List<GroupResponse> getGroups(String categorySlug);

    ToolContentResponse getPublicContent(String slug);

    /** Staff: ALL sections and FAQs (hidden / inactive too) for one tool. */
    ToolContentResponse getAdminContent(UUID toolId);

    /** Staff preview: ALL sections + FAQs for any non-deleted tool, even when it is not public yet. */
    ToolContentResponse getPreviewContent(String slug);

    SectionDto saveSection(UUID toolId, SectionDto input);

    void deleteSection(UUID toolId, UUID sectionId);

    void reorderSections(UUID toolId, List<UUID> orderedIds);

    FaqItemDto saveFaq(UUID toolId, FaqItemDto input);

    void deleteFaq(UUID toolId, UUID faqId);

    void reorderFaqs(UUID toolId, List<UUID> orderedIds);

    /** Replaces the tool's sections with {@code desired}: upsert by sectionKey (reviving soft-deleted rows), soft-delete the rest. */
    void syncSections(UUID toolId, List<SectionDto> desired);

    /** Replaces the tool's FAQs with {@code desired}: upsert by id (owned by this tool) or create, soft-delete the rest. */
    void syncFaqs(UUID toolId, List<FaqItemDto> desired);
}
