package com.shadowtools.features.catalog.service;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.shadowtools.enums.catalog.CategoryStatus;
import com.shadowtools.enums.catalog.ToolStatus;
import com.shadowtools.enums.catalog.ToolTier;
import com.shadowtools.features.catalog.models.ToolCategory;
import com.shadowtools.features.catalog.models.ToolDefinition;
import com.shadowtools.features.catalog.repository.ToolCategoryRepository;
import com.shadowtools.features.catalog.repository.ToolDefinitionRepository;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.boot.ApplicationArguments;
import org.springframework.boot.ApplicationRunner;
import org.springframework.core.annotation.Order;
import org.springframework.core.io.ClassPathResource;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;

import java.io.IOException;
import java.io.InputStream;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.stream.StreamSupport;

/**
 * Loads the registry (classpath catalog/categories.json + tools.json, generated from the SHADOWTOOLS_*_CATALOG.md files by
 * scripts/build_catalog.py) into the database on every start. Insert-or-update by stable code. Registry-owned fields are
 * refreshed; fields an admin manages in the dashboard (status, active, featured, premium, tier, SEO overrides) are never overwritten.
 */
@Component
@Order(0)
@RequiredArgsConstructor
@Slf4j
public class CatalogSyncService implements ApplicationRunner {

    private final ToolCategoryRepository categoryRepository;
    private final ToolDefinitionRepository toolRepository;
    private final ObjectMapper mapper;

    @Override
    @Transactional
    public void run(ApplicationArguments args) throws IOException {
        JsonNode categories = read("catalog/categories.json");
        JsonNode tools = read("catalog/tools.json");
        Map<String, ToolCategory> byCode = new HashMap<>();
        int newCats = 0, newTools = 0;
        for (JsonNode c : categories) {
            ToolCategory cat = categoryRepository.findByCode(c.path("id").asText()).orElse(null);
            boolean isNew = cat == null;
            if (isNew) {
                cat = new ToolCategory();
                cat.setCode(c.path("id").asText());
                cat.setStatus(CategoryStatus.valueOf(c.path("status").asText("PLANNED")));
                cat.setSeoTitle(c.path("seoTitle").asText(null));
                cat.setSeoDescription(c.path("seoDescription").asText(null));
                cat.setIntroContent(c.path("introContent").asText(null));
                newCats++;
            }
            cat.setName(c.path("name").asText());
            cat.setSlug(c.path("slug").asText());
            cat.setIcon(c.path("icon").asText(null));
            cat.setDescription(c.path("description").asText(null));
            cat.setSortOrder(c.path("order").asInt());
            cat.setPlannedTools(c.path("plannedTools").asInt());
            byCode.put(cat.getCode(), categoryRepository.save(cat));
        }
        for (JsonNode t : tools) {
            ToolDefinition tool = toolRepository.findByCode(t.path("id").asText()).orElse(null);
            boolean isNew = tool == null;
            if (isNew) {
                tool = new ToolDefinition();
                tool.setCode(t.path("id").asText());
                tool.setStatus(ToolStatus.valueOf(t.path("status").asText("PLANNED")));
                tool.setTier(ToolTier.valueOf(t.path("tier").asText("FREE")));
                tool.setPremium(t.path("premium").asBoolean(false));
                tool.setSeoTitle(t.path("seoTitle").asText(null));
                tool.setSeoDescription(t.path("seoDescription").asText(null));
                tool.setFeatured(t.path("featured").asBoolean(false));
                newTools++;
            }
            tool.setCategory(byCode.get(t.path("categoryId").asText()));
            tool.setName(t.path("name").asText());
            tool.setSlug(t.path("slug").asText());
            tool.setShortDescription(t.path("shortDescription").asText(null));
            tool.setStrategy(t.path("strategy").asText());
            tool.setEngine(t.path("engine").asText(null));
            tool.setSortOrder(t.path("sortOrder").asInt());
            tool.setVersionLabel(t.path("version").asText("1.0.0"));
            tool.setLimitations(t.path("limitations").asText(null));
            tool.setKeywords(t.path("keywords").asText(null));
            tool.setRelatedSlugs(String.join(",", StreamSupport.stream(t.path("related").spliterator(), false).map(JsonNode::asText).toList()));
            tool.setDefinitionJson(mapper.writeValueAsString(t));
            toolRepository.save(tool);
        }
        log.info("Catalog synced: {} categories ({} new), {} tools ({} new)", categories.size(), newCats, tools.size(), newTools);
    }

    private JsonNode read(String path) throws IOException {
        try (InputStream in = new ClassPathResource(path).getInputStream()) {
            return mapper.readTree(in);
        }
    }
}
