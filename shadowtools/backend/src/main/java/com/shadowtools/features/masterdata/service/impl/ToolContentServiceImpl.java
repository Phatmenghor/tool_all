package com.shadowtools.features.masterdata.service.impl;

import com.shadowtools.features.masterdata.component.CatalogLookup;
import com.shadowtools.exception.BusinessException;
import com.shadowtools.features.masterdata.dto.response.FaqItemDto;
import com.shadowtools.features.masterdata.dto.response.GroupResponse;
import com.shadowtools.features.masterdata.dto.response.SectionDto;
import com.shadowtools.features.masterdata.dto.response.ToolContentResponse;
import com.shadowtools.features.masterdata.mapper.ToolContentMapper;
import com.shadowtools.features.masterdata.models.ToolCategory;
import com.shadowtools.features.masterdata.models.ToolContentSection;
import com.shadowtools.features.masterdata.models.ToolDefinition;
import com.shadowtools.features.masterdata.models.ToolFaq;
import com.shadowtools.features.masterdata.repository.ToolCategoryRepository;
import com.shadowtools.features.masterdata.repository.ToolContentSectionRepository;
import com.shadowtools.features.masterdata.repository.ToolFaqRepository;
import com.shadowtools.features.masterdata.service.ToolContentService;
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
    private final ToolContentMapper toolContentMapper;

    @Override
    public List<GroupResponse> getGroups(String categorySlug) {
        return categoryRepository
                .findBySlugAndIsDeletedFalse(categorySlug)
                .map(
                        parent ->
                                categoryRepository
                                        .findByParentIdAndIsDeletedFalseOrderBySortOrderAsc(
                                                parent.getId())
                                        .stream()
                                        .map(toolContentMapper::toGroup)
                                        .toList())
                .orElse(List.of());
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
        UUID id = t.getId();
        var sections =
                includeHidden
                        ? sectionRepository.findByToolIdAndIsDeletedFalseOrderBySortOrderAsc(id)
                        : sectionRepository
                                .findByToolIdAndIsDeletedFalseAndVisibleTrueOrderBySortOrderAsc(
                                        id);
        var faqs =
                includeHidden
                        ? faqRepository.findByToolIdAndIsDeletedFalseOrderBySortOrderAsc(id)
                        : faqRepository
                                .findByToolIdAndIsDeletedFalseAndActiveTrueOrderBySortOrderAsc(id);
        return new ToolContentResponse(
                sections.stream().map(toolContentMapper::toDto).toList(),
                faqs.stream().map(toolContentMapper::toDto).toList());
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
        toolContentMapper.updateEntity(input, s);
        ToolContentSection saved = sectionRepository.save(s);
        return toolContentMapper.toDto(saved);
    }

    @Override
    @Transactional
    public void deleteSection(UUID toolId, UUID sectionId) {
        ToolContentSection s =
                sectionRepository
                        .findByIdAndToolIdAndIsDeletedFalse(sectionId, toolId)
                        .orElseThrow(() -> BusinessException.notFound("Section not found"));
        s.setIsDeleted(true);
        sectionRepository.save(s);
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
    }

    @Override
    @Transactional
    public FaqItemDto saveFaq(UUID toolId, FaqItemDto input) {
        ToolDefinition tool = catalogLookup.requireTool(toolId);
        ToolFaq f =
                input.getId() != null
                        ? faqRepository
                                .findByIdAndToolIdAndIsDeletedFalse(input.getId(), toolId)
                                .orElseThrow(() -> BusinessException.notFound("FAQ not found"))
                        : new ToolFaq();
        f.setTool(tool);
        toolContentMapper.updateEntity(input, f);
        ToolFaq saved = faqRepository.save(f);
        return toolContentMapper.toDto(saved);
    }

    @Override
    @Transactional
    public void deleteFaq(UUID toolId, UUID faqId) {
        ToolFaq f =
                faqRepository
                        .findByIdAndToolIdAndIsDeletedFalse(faqId, toolId)
                        .orElseThrow(() -> BusinessException.notFound("FAQ not found"));
        f.setIsDeleted(true);
        faqRepository.save(f);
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
            toolContentMapper.updateEntity(in, s);
            if (in.getSortOrder() <= 0) s.setSortOrder(i + 1);
            sectionRepository.save(s);
        }
        for (ToolContentSection existing :
                sectionRepository.findByToolIdAndIsDeletedFalseOrderBySortOrderAsc(toolId)) {
            if (!keys.contains(existing.getSectionKey())) {
                existing.setIsDeleted(true);
                sectionRepository.save(existing);
            }
        }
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
            toolContentMapper.updateEntity(in, f);
            if (in.getSortOrder() <= 0) f.setSortOrder(i + 1);
            kept.add(faqRepository.save(f).getId());
        }
        for (ToolFaq existing : live) {
            if (!kept.contains(existing.getId())) {
                existing.setIsDeleted(true);
                faqRepository.save(existing);
            }
        }
    }
}
