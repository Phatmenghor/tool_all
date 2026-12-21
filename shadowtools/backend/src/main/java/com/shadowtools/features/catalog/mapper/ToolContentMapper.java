package com.shadowtools.features.catalog.mapper;

import com.shadowtools.features.catalog.dto.CatalogDtos.ToolTranslationDto;
import com.shadowtools.features.catalog.dto.ToolContentDtos.FaqItemDto;
import com.shadowtools.features.catalog.dto.ToolContentDtos.GroupResponse;
import com.shadowtools.features.catalog.dto.ToolContentDtos.SectionDto;
import com.shadowtools.features.catalog.models.ToolCategory;
import com.shadowtools.features.catalog.models.ToolContentSection;
import com.shadowtools.features.catalog.models.ToolFaq;
import com.shadowtools.features.catalog.models.ToolTranslation;
import com.shadowtools.shared.security.HtmlSanitizerService;
import org.mapstruct.Mapper;
import org.mapstruct.Mapping;
import org.mapstruct.Named;
import org.mapstruct.ReportingPolicy;
import org.springframework.beans.factory.annotation.Autowired;

/**
 * Guide content and category groups. HTML bodies are sanitized on every read (only the fields
 * marked "safeHtml").
 */
@Mapper(componentModel = "spring", unmappedTargetPolicy = ReportingPolicy.ERROR)
public abstract class ToolContentMapper {

    @Autowired protected HtmlSanitizerService sanitizer;

    @Named("safeHtml")
    protected String safeHtml(String html) {
        return sanitizer.sanitize(html);
    }

    @Mapping(target = "bodyHtmlEn", qualifiedByName = "safeHtml")
    @Mapping(target = "bodyHtmlKh", qualifiedByName = "safeHtml")
    @Mapping(target = "sortOrder", defaultValue = "0")
    @Mapping(target = "visible", expression = "java(Boolean.TRUE.equals(section.getVisible()))")
    public abstract SectionDto toDto(ToolContentSection section);

    @Mapping(target = "answerHtmlEn", qualifiedByName = "safeHtml")
    @Mapping(target = "answerHtmlKh", qualifiedByName = "safeHtml")
    @Mapping(target = "sortOrder", defaultValue = "0")
    @Mapping(target = "active", expression = "java(Boolean.TRUE.equals(faq.getActive()))")
    public abstract FaqItemDto toDto(ToolFaq faq);

    @Mapping(target = "sortOrder", defaultValue = "0")
    @Mapping(target = "plannedTools", defaultValue = "0")
    public abstract GroupResponse toGroup(ToolCategory category);

    public abstract ToolTranslationDto toDto(ToolTranslation translation);
}
