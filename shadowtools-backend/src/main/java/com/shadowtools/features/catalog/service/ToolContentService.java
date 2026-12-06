package com.shadowtools.features.catalog.service;

import com.shadowtools.exception.BusinessException;
import com.shadowtools.features.audit.service.AuditLogService;
import com.shadowtools.features.catalog.models.ToolContentSection;
import com.shadowtools.features.catalog.models.ToolDefinition;
import com.shadowtools.features.catalog.models.ToolFaq;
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
@Service
@RequiredArgsConstructor
@Transactional(readOnly = true)
public class ToolContentService {

    private final ToolDefinitionRepository toolRepository;
    private final ToolContentSectionRepository sectionRepository;
    private final ToolFaqRepository faqRepository;
    private final HtmlSanitizerService sanitizer;
    private final AuditLogService auditLogService;
    private final SecurityUtils securityUtils;

    public record SectionDto(UUID id, String sectionKey, String sectionType, String titleEn, String titleKh,
                             String bodyHtmlEn, String bodyHtmlKh, int sortOrder, boolean visible) {}

    public record FaqItemDto(UUID id, String questionEn, String questionKh, String answerHtmlEn,
                             String answerHtmlKh, int sortOrder, boolean active) {}

    public record ToolContentDto(List<SectionDto> sections, List<FaqItemDto> faqs) {}

    public ToolContentDto getPublicContent(String slug) {
        ToolDefinition t = toolRepository.findBySlug(slug).stream().findFirst()
                .filter(x -> Boolean.TRUE.equals(x.getActive())
                        && Boolean.TRUE.equals(x.getEnabled())
                        && Boolean.TRUE.equals(x.getPublished())
                        && !Boolean.TRUE.equals(x.getArchived())
                        && x.getStatus().isUsable())
                .orElseThrow(() -> BusinessException.notFound("Tool not found"));
        return contentOf(t, false);
    }

    /** Staff: ALL sections and FAQs (hidden / inactive too) for one tool. */
    public ToolContentDto getAdminContent(UUID toolId) {
        ToolDefinition t = toolRepository.findByIdAndIsDeletedFalse(toolId).orElseThrow(() -> BusinessException.notFound("Tool not found"));
        return contentOf(t, true);
    }

    /** Staff preview: ALL sections + FAQs for any non-deleted tool, even when it is not public yet. */
    public ToolContentDto getPreviewContent(String slug) {
        ToolDefinition t = toolRepository.findBySlug(slug).stream()
                .filter(x -> !Boolean.TRUE.equals(x.getIsDeleted()))
                .findFirst()
                .orElseThrow(() -> BusinessException.notFound("Tool not found"));
        return contentOf(t, true);
    }

    private ToolContentDto contentOf(ToolDefinition t, boolean includeHidden) {
        List<SectionDto> sections = sectionRepository.findByToolIdAndIsDeletedFalseOrderBySortOrderAsc(t.getId())
                .stream()
                .filter(s -> includeHidden || Boolean.TRUE.equals(s.getVisible()))
                .map(s -> new SectionDto(
                        s.getId(), s.getSectionKey(), s.getSectionType(),
                        s.getTitleEn(), s.getTitleKh(),
                        sanitizer.sanitize(s.getBodyHtmlEn()),
                        sanitizer.sanitize(s.getBodyHtmlKh()),
                        s.getSortOrder(), Boolean.TRUE.equals(s.getVisible())))
                .toList();

        List<FaqItemDto> faqs = faqRepository.findByToolIdAndIsDeletedFalseOrderBySortOrderAsc(t.getId())
                .stream()
                .filter(f -> includeHidden || Boolean.TRUE.equals(f.getActive()))
                .map(f -> new FaqItemDto(
                        f.getId(), f.getQuestionEn(), f.getQuestionKh(),
                        sanitizer.sanitize(f.getAnswerHtmlEn()),
                        sanitizer.sanitize(f.getAnswerHtmlKh()),
                        f.getSortOrder(), Boolean.TRUE.equals(f.getActive())))
                .toList();

        return new ToolContentDto(sections, faqs);
    }

    @Transactional
    public SectionDto saveSection(UUID toolId, SectionDto input) {
        ToolDefinition tool = toolRepository.findByIdAndIsDeletedFalse(toolId)
                .orElseThrow(() -> BusinessException.notFound("Tool not found"));
        ToolContentSection s = sectionRepository.findByToolIdAndSectionKeyAndIsDeletedFalse(toolId, input.sectionKey())
                .orElseGet(() -> {
                    ToolContentSection created = new ToolContentSection();
                    created.setTool(tool);
                    created.setSectionKey(input.sectionKey());
                    return created;
                });
        boolean isNew = s.getId() == null;
        s.setSectionType(input.sectionType() == null || input.sectionType().isBlank() ? "HTML" : input.sectionType());
        s.setTitleEn(input.titleEn());
        s.setTitleKh(input.titleKh());
        s.setBodyHtmlEn(sanitizer.sanitize(input.bodyHtmlEn()));
        s.setBodyHtmlKh(sanitizer.sanitize(input.bodyHtmlKh()));
        s.setSortOrder(input.sortOrder());
        s.setVisible(input.visible());
        ToolContentSection saved = sectionRepository.save(s);
        audit(isNew ? "CREATE" : "UPDATE", "TOOL_SECTION", saved.getId().toString(), tool.getSlug() + ":" + saved.getSectionKey());
        return new SectionDto(saved.getId(), saved.getSectionKey(), saved.getSectionType(),
                saved.getTitleEn(), saved.getTitleKh(),
                sanitizer.sanitize(saved.getBodyHtmlEn()), sanitizer.sanitize(saved.getBodyHtmlKh()),
                saved.getSortOrder(), Boolean.TRUE.equals(saved.getVisible()));
    }

    @Transactional
    public void deleteSection(UUID toolId, UUID sectionId) {
        ToolContentSection s = sectionRepository.findById(sectionId)
                .filter(x -> !Boolean.TRUE.equals(x.getIsDeleted()) && x.getTool().getId().equals(toolId))
                .orElseThrow(() -> BusinessException.notFound("Section not found"));
        s.setIsDeleted(true);
        sectionRepository.save(s);
        audit("DELETE", "TOOL_SECTION", sectionId.toString(), "toolId=" + toolId);
    }

    @Transactional
    public void reorderSections(UUID toolId, List<UUID> orderedIds) {
        List<ToolContentSection> list = sectionRepository.findByToolIdAndIsDeletedFalseOrderBySortOrderAsc(toolId);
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

    @Transactional
    public FaqItemDto saveFaq(UUID toolId, FaqItemDto input) {
        ToolDefinition tool = toolRepository.findByIdAndIsDeletedFalse(toolId)
                .orElseThrow(() -> BusinessException.notFound("Tool not found"));
        ToolFaq f = input.id() != null
                ? faqRepository.findById(input.id()).filter(x -> !Boolean.TRUE.equals(x.getIsDeleted()) && x.getTool().getId().equals(toolId))
                        .orElseThrow(() -> BusinessException.notFound("FAQ not found"))
                : new ToolFaq();
        boolean isNew = f.getId() == null;
        f.setTool(tool);
        f.setQuestionEn(input.questionEn());
        f.setQuestionKh(input.questionKh());
        f.setAnswerHtmlEn(sanitizer.sanitize(input.answerHtmlEn()));
        f.setAnswerHtmlKh(sanitizer.sanitize(input.answerHtmlKh()));
        f.setSortOrder(input.sortOrder());
        f.setActive(input.active());
        ToolFaq saved = faqRepository.save(f);
        audit(isNew ? "CREATE" : "UPDATE", "TOOL_FAQ", saved.getId().toString(), tool.getSlug());
        return new FaqItemDto(saved.getId(), saved.getQuestionEn(), saved.getQuestionKh(),
                sanitizer.sanitize(saved.getAnswerHtmlEn()), sanitizer.sanitize(saved.getAnswerHtmlKh()),
                saved.getSortOrder(), Boolean.TRUE.equals(saved.getActive()));
    }

    @Transactional
    public void deleteFaq(UUID toolId, UUID faqId) {
        ToolFaq f = faqRepository.findById(faqId)
                .filter(x -> !Boolean.TRUE.equals(x.getIsDeleted()) && x.getTool().getId().equals(toolId))
                .orElseThrow(() -> BusinessException.notFound("FAQ not found"));
        f.setIsDeleted(true);
        faqRepository.save(f);
        audit("DELETE", "TOOL_FAQ", faqId.toString(), "toolId=" + toolId);
    }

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

    /** Replaces the tool's sections with {@code desired}: upsert by sectionKey (reviving soft-deleted rows), soft-delete the rest. */
    @Transactional
    public void syncSections(UUID toolId, List<SectionDto> desired) {
        ToolDefinition tool = toolRepository.findByIdAndIsDeletedFalse(toolId)
                .orElseThrow(() -> BusinessException.notFound("Tool not found"));
        Set<String> keys = new HashSet<>();
        for (int i = 0; i < desired.size(); i++) {
            SectionDto in = desired.get(i);
            String key = in.sectionKey() == null ? "" : in.sectionKey().trim();
            if (key.isEmpty() || key.length() > 60) throw BusinessException.badRequest("Every section needs a sectionKey (max 60 characters)", "INVALID_SECTION", null);
            if (!keys.add(key)) throw BusinessException.badRequest("Duplicate sectionKey: " + key, "INVALID_SECTION", null);
            ToolContentSection s = sectionRepository.findByToolIdAndSectionKey(toolId, key).orElseGet(() -> {
                ToolContentSection created = new ToolContentSection();
                created.setTool(tool);
                created.setSectionKey(key);
                return created;
            });
            s.setIsDeleted(false);
            s.setSectionType(in.sectionType() == null || in.sectionType().isBlank() ? "HTML" : in.sectionType());
            s.setTitleEn(in.titleEn());
            s.setTitleKh(in.titleKh());
            s.setBodyHtmlEn(sanitizer.sanitize(in.bodyHtmlEn()));
            s.setBodyHtmlKh(sanitizer.sanitize(in.bodyHtmlKh()));
            s.setSortOrder(in.sortOrder() <= 0 ? i + 1 : in.sortOrder());
            s.setVisible(in.visible());
            sectionRepository.save(s);
        }
        for (ToolContentSection existing : sectionRepository.findByToolIdAndIsDeletedFalseOrderBySortOrderAsc(toolId)) {
            if (!keys.contains(existing.getSectionKey())) {
                existing.setIsDeleted(true);
                sectionRepository.save(existing);
            }
        }
        audit("SYNC", "TOOL_SECTION", toolId.toString(), tool.getSlug() + " count=" + desired.size());
    }

    /** Replaces the tool's FAQs with {@code desired}: upsert by id (owned by this tool) or create, soft-delete the rest. */
    @Transactional
    public void syncFaqs(UUID toolId, List<FaqItemDto> desired) {
        ToolDefinition tool = toolRepository.findByIdAndIsDeletedFalse(toolId)
                .orElseThrow(() -> BusinessException.notFound("Tool not found"));
        List<ToolFaq> live = faqRepository.findByToolIdAndIsDeletedFalseOrderBySortOrderAsc(toolId);
        Set<UUID> kept = new HashSet<>();
        for (int i = 0; i < desired.size(); i++) {
            FaqItemDto in = desired.get(i);
            if (in.questionEn() == null || in.questionEn().isBlank()) throw BusinessException.badRequest("Every FAQ needs an English question", "INVALID_FAQ", null);
            ToolFaq f = in.id() == null ? null : live.stream().filter(x -> x.getId().equals(in.id())).findFirst().orElse(null);
            if (f == null) f = new ToolFaq();
            f.setTool(tool);
            f.setQuestionEn(in.questionEn());
            f.setQuestionKh(in.questionKh());
            f.setAnswerHtmlEn(sanitizer.sanitize(in.answerHtmlEn()));
            f.setAnswerHtmlKh(sanitizer.sanitize(in.answerHtmlKh()));
            f.setSortOrder(in.sortOrder() <= 0 ? i + 1 : in.sortOrder());
            f.setActive(in.active());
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
        String actor = securityUtils.getCurrentUserOptional().map(u -> u.getEmail()).orElse("system");
        auditLogService.record(actor, action, entity, entityId, details);
    }
}
