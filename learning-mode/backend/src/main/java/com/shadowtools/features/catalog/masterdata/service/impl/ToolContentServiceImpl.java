package com.shadowtools.features.catalog.masterdata.service.impl;

import com.shadowtools.features.catalog.masterdata.component.CategoryLookup;
import com.shadowtools.exception.BusinessException;
import com.shadowtools.features.catalog.masterdata.dto.response.FaqItemDto;
import com.shadowtools.features.catalog.masterdata.dto.response.SectionDto;
import com.shadowtools.features.catalog.masterdata.dto.response.ToolContentResponse;
import com.shadowtools.features.catalog.masterdata.mapper.ToolContentMapper;
import com.shadowtools.features.catalog.masterdata.models.ToolContentSection;
import com.shadowtools.features.catalog.masterdata.models.ToolDefinition;
import com.shadowtools.features.catalog.masterdata.models.ToolFaq;
import com.shadowtools.features.catalog.masterdata.repository.ToolContentSectionRepository;
import com.shadowtools.features.catalog.masterdata.repository.ToolFaqRepository;
import com.shadowtools.features.catalog.masterdata.service.ToolContentService;
import java.util.List;
import java.util.UUID;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/** Reads, sanitizes and maintains localized guides and FAQs. */
@Service
@RequiredArgsConstructor
@Transactional(readOnly = true)
public class ToolContentServiceImpl implements ToolContentService {

    private final CategoryLookup categoryLookup;
    private final ToolContentSectionRepository sectionRepository;
    private final ToolFaqRepository faqRepository;
    private final ToolContentMapper toolContentMapper;

    @Override
    public ToolContentResponse getPublicContent(String slug) {
        ToolDefinition t =
                categoryLookup
                        .firstBySlug(slug)
                        .filter(
                                x ->
                                        Boolean.TRUE.equals(x.getActive())
                                                && Boolean.TRUE.equals(x.getEnabled())
                                                && Boolean.TRUE.equals(x.getPublished())
                                                && !Boolean.TRUE.equals(x.getArchived())
                                                && x.getStatus().isUsable())
                        .orElseThrow(CategoryLookup::toolNotFound);
        return contentOf(t, false);
    }

    @Override
    public ToolContentResponse getPreviewContent(String slug) {
        ToolDefinition t = categoryLookup.requirePreviewTool(slug);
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
        ToolDefinition tool = categoryLookup.requireTool(toolId);
        ToolContentSection s =
                sectionRepository
                        .findByToolIdAndSectionKey(toolId, input.getSectionKey())
                        .orElseGet(
                                () -> {
                                    ToolContentSection created = new ToolContentSection();
                                    created.setTool(tool);
                                    created.setSectionKey(input.getSectionKey());
                                    return created;
                                });
        s.restore();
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
        s.softDelete();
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
        ToolDefinition tool = categoryLookup.requireTool(toolId);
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
}
