package com.shadowtools.features.catalog.service.impl;

import com.shadowtools.features.catalog.component.CatalogLookup;
import com.shadowtools.exception.BusinessException;
import com.shadowtools.features.admin.service.AuditLogService;
import com.shadowtools.features.catalog.dto.ToolContentDtos.FaqItemDto;
import com.shadowtools.features.catalog.dto.ToolContentDtos.GroupResponse;
import com.shadowtools.features.catalog.dto.ToolContentDtos.SectionDto;
import com.shadowtools.features.catalog.dto.ToolContentDtos.ToolContentResponse;
import com.shadowtools.features.catalog.mapper.ToolContentMapper;
import com.shadowtools.features.catalog.models.ToolCategory;
import com.shadowtools.features.catalog.models.ToolContentSection;
import com.shadowtools.features.catalog.models.ToolDefinition;
import com.shadowtools.features.catalog.models.ToolFaq;
import com.shadowtools.features.catalog.repository.ToolCategoryRepository;
import com.shadowtools.features.catalog.repository.ToolContentSectionRepository;
import com.shadowtools.features.catalog.repository.ToolFaqRepository;
import com.shadowtools.features.catalog.service.ToolContentService;
import com.shadowtools.security.SecurityUtils;
import com.shadowtools.shared.security.HtmlSanitizerService;
import java.util.HashSet;
import java.util.List;
import java.util.Set;
import java.util.UUID;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/** Reads, sanitizes and maintains localized guides and FAQs. */
@Service
@RequiredArgsConstructor
@Transactional(readOnly = true)
public class ToolContentServiceImpl implements ToolContentService {

    private final CatalogLookup catalogLookup;
    private final ToolCategoryRepository categoryRepository;
    private final ToolContentSectionRepository sectionRepository;
    private final ToolFaqRepository faqRepository;
    private final HtmlSanitizerService sanitizer;
    private final AuditLogService auditLogService;
    private final SecurityUtils securityUtils;
    private final ToolContentMapper toolContentMapper;

    @Override
    public List<GroupResponse> getGroups(String categorySlug) {
        ToolCategory parent =
                categoryRepository.findBySlugAndIsDeletedFalse(categorySlug).orElse(null);
        if (parent == null) return List.of();
        return categoryRepository.findByIsDeletedFalseOrderBySortOrderAsc().stream()
                .filter(c -> c.getParent() != null && c.getParent().getId().equals(parent.getId()))
                .map(toolContentMapper::toGroup)
                .toList();
    }

    @Override
    public ToolContentResponse getPublicContent(String slug) {
        ToolDefinition t =
                catalogLookup
                        .firstBySlug(slug)
                        .filter(
                                x ->
                                        Boolean.TRUE.equals(x.getActive())
                                                && Boolean.TRUE.equals(x.getEnabled())
                                                && Boolean.TRUE.equals(x.getPublished())
                                                && !Boolean.TRUE.equals(x.getArchived())
                                                && x.getStatus().isUsable())
                        .orElseThrow(CatalogLookup::toolNotFound);
        return contentOf(t, false);
    }

    @Override
    public ToolContentResponse getAdminContent(UUID toolId) {
        ToolDefinition t = catalogLookup.requireTool(toolId);
        return contentOf(t, true);
    }

    @Override
    public ToolContentResponse getPreviewContent(String slug) {
        ToolDefinition t = catalogLookup.requirePreviewTool(slug);
        return contentOf(t, true);
    }

    private ToolContentResponse contentOf(ToolDefinition t, boolean includeHidden) {
        List<SectionDto> sections =
                sectionRepository
                        .findByToolIdAndIsDeletedFalseOrderBySortOrderAsc(t.getId())
                        .stream()
                        .filter(s -> includeHidden || Boolean.TRUE.equals(s.getVisible()))
                        .map(toolContentMapper::toDto)
                        .toList();

        List<FaqItemDto> faqs =
                faqRepository.findByToolIdAndIsDeletedFalseOrderBySortOrderAsc(t.getId()).stream()
                        .filter(f -> includeHidden || Boolean.TRUE.equals(f.getActive()))
                        .map(toolContentMapper::toDto)
                        .toList();

        return new ToolContentResponse(sections, faqs);
    }

    @Override
    @Transactional
    public SectionDto saveSection(UUID toolId, SectionDto input) {
        ToolDefinition tool = catalogLookup.requireTool(toolId);
        ToolContentSection s =
                sectionRepository
                        .findByToolIdAndSectionKeyAndIsDeletedFalse(toolId, input.getSectionKey())
                        .orElseGet(
                                () -> {
                                    ToolContentSection created = new ToolContentSection();
                                    created.setTool(tool);
                                    created.setSectionKey(input.getSectionKey());
                                    return created;
                                });
        boolean isNew = s.getId() == null;
        s.setSectionType(
                input.getSectionType() == null || input.getSectionType().isBlank()
                        ? "HTML"
                        : input.getSectionType());
        s.setTitleEn(input.getTitleEn());
        s.setTitleKh(input.getTitleKh());
        s.setBodyHtmlEn(sanitizer.sanitize(input.getBodyHtmlEn()));
        s.setBodyHtmlKh(sanitizer.sanitize(input.getBodyHtmlKh()));
        s.setSortOrder(input.getSortOrder());
        s.setVisible(input.getVisible());
        ToolContentSection saved = sectionRepository.save(s);
        audit(
                isNew ? "CREATE" : "UPDATE",
                "TOOL_SECTION",
                saved.getId().toString(),
                tool.getSlug() + ":" + saved.getSectionKey());
        return toolContentMapper.toDto(saved);
    }

    @Override
    @Transactional
    public void deleteSection(UUID toolId, UUID sectionId) {
        ToolContentSection s =
                sectionRepository
                        .findById(sectionId)
                        .filter(
                                x ->
                                        !Boolean.TRUE.equals(x.getIsDeleted())
                                                && x.getTool().getId().equals(toolId))
                        .orElseThrow(() -> BusinessException.notFound("Section not found"));
        s.setIsDeleted(true);
        sectionRepository.save(s);
        audit("DELETE", "TOOL_SECTION", sectionId.toString(), "toolId=" + toolId);
    }

    @Override
    @Transactional
    public void reorderSections(UUID toolId, List<UUID> orderedIds) {
        List<ToolContentSection> list =
                sectionRepository.findByToolIdAndIsDeletedFalseOrderBySortOrderAsc(toolId);
        for (int i = 0; i < orderedIds.size(); i++) {
            UUID id = orderedIds.get(i);
            for (ToolContentSection s : list) {
                if (s.getId().equals(id)) {
                    s.setSortOrder(i + 1);
                    sectionRepository.save(s);
                }
            }
        }
        audit("REORDER", "TOOL_SECTION", toolId.toString(), "count=" + orderedIds.size());
    }

    @Override
    @Transactional
    public FaqItemDto saveFaq(UUID toolId, FaqItemDto input) {
        ToolDefinition tool = catalogLookup.requireTool(toolId);
        ToolFaq f =
                input.getId() != null
                        ? faqRepository
                                .findById(input.getId())
                                .filter(
                                        x ->
                                                !Boolean.TRUE.equals(x.getIsDeleted())
                                                        && x.getTool().getId().equals(toolId))
                                .orElseThrow(() -> BusinessException.notFound("FAQ not found"))
                        : new ToolFaq();
        boolean isNew = f.getId() == null;
        f.setTool(tool);
        f.setQuestionEn(input.getQuestionEn());
        f.setQuestionKh(input.getQuestionKh());
        f.setAnswerHtmlEn(sanitizer.sanitize(input.getAnswerHtmlEn()));
        f.setAnswerHtmlKh(sanitizer.sanitize(input.getAnswerHtmlKh()));
        f.setSortOrder(input.getSortOrder());
        f.setActive(input.getActive());
        ToolFaq saved = faqRepository.save(f);
        audit(isNew ? "CREATE" : "UPDATE", "TOOL_FAQ", saved.getId().toString(), tool.getSlug());
        return toolContentMapper.toDto(saved);
    }

    @Override
    @Transactional
    public void deleteFaq(UUID toolId, UUID faqId) {
        ToolFaq f =
                faqRepository
                        .findById(faqId)
                        .filter(
                                x ->
                                        !Boolean.TRUE.equals(x.getIsDeleted())
                                                && x.getTool().getId().equals(toolId))
                        .orElseThrow(() -> BusinessException.notFound("FAQ not found"));
        f.setIsDeleted(true);
        faqRepository.save(f);
        audit("DELETE", "TOOL_FAQ", faqId.toString(), "toolId=" + toolId);
    }

    @Override
    @Transactional
    public void reorderFaqs(UUID toolId, List<UUID> orderedIds) {
        List<ToolFaq> list = faqRepository.findByToolIdAndIsDeletedFalseOrderBySortOrderAsc(toolId);
        for (int i = 0; i < orderedIds.size(); i++) {
            UUID id = orderedIds.get(i);
            for (ToolFaq f : list) {
                if (f.getId().equals(id)) {
                    f.setSortOrder(i + 1);
                    faqRepository.save(f);
                }
            }
        }
        audit("REORDER", "TOOL_FAQ", toolId.toString(), "count=" + orderedIds.size());
    }

    @Override
    @Transactional
    public void syncSections(UUID toolId, List<SectionDto> desired) {
        ToolDefinition tool = catalogLookup.requireTool(toolId);
        Set<String> keys = new HashSet<>();
        for (int i = 0; i < desired.size(); i++) {
            SectionDto in = desired.get(i);
            String key = in.getSectionKey() == null ? "" : in.getSectionKey().trim();
            if (key.isEmpty() || key.length() > 60)
                throw BusinessException.badRequest(
                        "Every section needs a sectionKey (max 60 characters)",
                        "INVALID_SECTION",
                        null);
            if (!keys.add(key))
                throw BusinessException.badRequest(
                        "Duplicate sectionKey: " + key, "INVALID_SECTION", null);
            ToolContentSection s =
                    sectionRepository
                            .findByToolIdAndSectionKey(toolId, key)
                            .orElseGet(
                                    () -> {
                                        ToolContentSection created = new ToolContentSection();
                                        created.setTool(tool);
                                        created.setSectionKey(key);
                                        return created;
                                    });
            s.setIsDeleted(false);
            s.setSectionType(
                    in.getSectionType() == null || in.getSectionType().isBlank()
                            ? "HTML"
                            : in.getSectionType());
            s.setTitleEn(in.getTitleEn());
            s.setTitleKh(in.getTitleKh());
            s.setBodyHtmlEn(sanitizer.sanitize(in.getBodyHtmlEn()));
            s.setBodyHtmlKh(sanitizer.sanitize(in.getBodyHtmlKh()));
            s.setSortOrder(in.getSortOrder() <= 0 ? i + 1 : in.getSortOrder());
            s.setVisible(in.getVisible());
            sectionRepository.save(s);
        }
        for (ToolContentSection existing :
                sectionRepository.findByToolIdAndIsDeletedFalseOrderBySortOrderAsc(toolId)) {
            if (!keys.contains(existing.getSectionKey())) {
                existing.setIsDeleted(true);
                sectionRepository.save(existing);
            }
        }
        audit(
                "SYNC",
                "TOOL_SECTION",
                toolId.toString(),
                tool.getSlug() + " count=" + desired.size());
    }

    @Override
    @Transactional
    public void syncFaqs(UUID toolId, List<FaqItemDto> desired) {
        ToolDefinition tool = catalogLookup.requireTool(toolId);
        List<ToolFaq> live = faqRepository.findByToolIdAndIsDeletedFalseOrderBySortOrderAsc(toolId);
        Set<UUID> kept = new HashSet<>();
        for (int i = 0; i < desired.size(); i++) {
            FaqItemDto in = desired.get(i);
            if (in.getQuestionEn() == null || in.getQuestionEn().isBlank())
                throw BusinessException.badRequest(
                        "Every FAQ needs an English question", "INVALID_FAQ", null);
            ToolFaq f =
                    in.getId() == null
                            ? null
                            : live.stream()
                                    .filter(x -> x.getId().equals(in.getId()))
                                    .findFirst()
                                    .orElse(null);
            if (f == null) f = new ToolFaq();
            f.setTool(tool);
            f.setQuestionEn(in.getQuestionEn());
            f.setQuestionKh(in.getQuestionKh());
            f.setAnswerHtmlEn(sanitizer.sanitize(in.getAnswerHtmlEn()));
            f.setAnswerHtmlKh(sanitizer.sanitize(in.getAnswerHtmlKh()));
            f.setSortOrder(in.getSortOrder() <= 0 ? i + 1 : in.getSortOrder());
            f.setActive(in.getActive());
            kept.add(faqRepository.save(f).getId());
        }
        for (ToolFaq existing : live) {
            if (!kept.contains(existing.getId())) {
                existing.setIsDeleted(true);
                faqRepository.save(existing);
            }
        }
        audit("SYNC", "TOOL_FAQ", toolId.toString(), tool.getSlug() + " count=" + desired.size());
    }

    private void audit(String action, String entity, String entityId, String details) {
        String actor = securityUtils.currentActor();
        auditLogService.record(actor, action, entity, entityId, details);
    }
}
