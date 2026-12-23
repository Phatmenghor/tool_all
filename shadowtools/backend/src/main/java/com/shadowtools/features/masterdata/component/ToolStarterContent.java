package com.shadowtools.features.masterdata.component;

import com.fasterxml.jackson.core.type.TypeReference;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.shadowtools.features.masterdata.models.ToolContentSection;
import com.shadowtools.features.masterdata.models.ToolDefinition;
import com.shadowtools.features.masterdata.repository.ToolContentSectionRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.core.io.ClassPathResource;
import org.springframework.stereotype.Component;
import org.springframework.web.util.HtmlUtils;

import java.io.IOException;
import java.io.InputStream;
import java.io.UncheckedIOException;
import java.util.List;
import java.util.Map;

/**
 * Starter guide (English + Khmer) for a tool created in the admin site, read from {@code
 * category/tool-starter-content.json}. {name} and {description} are replaced with the tool's own
 * text.
 */
@Component
@RequiredArgsConstructor
public class ToolStarterContent {

    private final ObjectMapper mapper;
    private final ToolContentSectionRepository sectionRepository;

    public void seed(ToolDefinition tool) {
        String name = HtmlUtils.htmlEscape(tool.getName());
        String description =
                HtmlUtils.htmlEscape(
                        tool.getShortDescription() == null
                                ? tool.getName()
                                : tool.getShortDescription());
        List<ToolContentSection> sections =
                templates().stream()
                        .map(
                                template -> {
                                    ToolContentSection section = new ToolContentSection();
                                    section.setTool(tool);
                                    section.setSectionKey(template.get("sectionKey"));
                                    section.setSectionType(template.get("sectionType"));
                                    section.setTitleEn(template.get("titleEn"));
                                    section.setTitleKh(template.get("titleKh"));
                                    section.setBodyHtmlEn(fill(template.get("bodyHtmlEn"), name, description));
                                    section.setBodyHtmlKh(fill(template.get("bodyHtmlKh"), name, description));
                                    section.setSortOrder(Integer.parseInt(template.get("sortOrder")));
                                    section.setVisible(true);
                                    return section;
                                })
                        .toList();
        sectionRepository.saveAll(sections);
    }

    private static String fill(String html, String name, String description) {
        return html.replace("{name}", name).replace("{description}", description);
    }

    private List<Map<String, String>> templates() {
        try (InputStream in = new ClassPathResource("category/tool-starter-content.json").getInputStream()) {
            return mapper.readValue(in, new TypeReference<>() {});
        } catch (IOException e) {
            throw new UncheckedIOException(e);
        }
    }
}
