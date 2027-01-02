package com.shadowtools.feature;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;

import ch.qos.logback.classic.Level;
import ch.qos.logback.classic.Logger;
import ch.qos.logback.classic.spi.ILoggingEvent;
import ch.qos.logback.core.read.ListAppender;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.node.ObjectNode;
import com.shadowtools.features.catalog.masterdata.component.CategoryTree;
import com.shadowtools.features.catalog.masterdata.mapper.CategoryMapper;
import com.shadowtools.features.catalog.masterdata.models.ToolCategory;
import com.shadowtools.features.catalog.masterdata.models.ToolCategoryLink;
import com.shadowtools.features.catalog.masterdata.models.ToolDefinition;
import com.shadowtools.features.catalog.masterdata.repository.ToolCategoryLinkRepository;
import com.shadowtools.features.catalog.masterdata.repository.ToolCategoryRepository;
import com.shadowtools.features.catalog.masterdata.repository.ToolDefinitionRepository;
import com.shadowtools.support.AbstractApiTest;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.MediaType;
import org.springframework.transaction.support.TransactionTemplate;

class CatalogQueryApiTest extends AbstractApiTest {

    @Autowired private ToolDefinitionRepository tools;
    @Autowired private ToolCategoryRepository categories;
    @Autowired private ToolCategoryLinkRepository links;
    @Autowired private CategoryMapper mapper;
    @Autowired private CategoryTree tree;
    @Autowired private TransactionTemplate tx;

    @Test
    void adminListItemsMatchTheFullEntityIncludingPresets() throws Exception {
        String base = "merge-pdf";
        String preset = "rotate-pdf";
        UUID presetId = UUID.fromString(toolId(preset));
        UUID before =
                jdbc.queryForObject(
                        "select preset_of_id from tool_definitions where id = ?", UUID.class, presetId);
        jdbc.update(
                "update tool_definitions set preset_of_id = ? where id = ?",
                UUID.fromString(toolId(base)),
                presetId);
        try {
            JsonNode items =
                    list("{\"slugs\":[\"merge-pdf\",\"rotate-pdf\"]}").path("content");
            assertThat(items).hasSize(2);
            for (JsonNode item : items) {
                ToolDefinition full =
                        tools.findByIdAndIsDeletedFalse(UUID.fromString(item.path("id").asText()))
                                .orElseThrow();
                // the owner's test mark is not part of the tool itself
                assertThat(((ObjectNode) item).remove("testStatus").asText()).isEqualTo("PENDING");
                assertThat(item)
                        .isEqualTo(
                                json.readTree(
                                        json.writeValueAsString(
                                                mapper.toSummary(full, true, null, Map.of()))));
            }
        } finally {
            jdbc.update(
                    "update tool_definitions set preset_of_id = ? where id = ?", before, presetId);
        }
    }

    @Test
    void adminListPagesSortsByRelatedColumnsAndSkipsTheLargeColumns() throws Exception {
        JsonNode[] page = new JsonNode[1];
        List<String> sql =
                sqlOf(
                        () ->
                                page[0] =
                                        list(
                                                "{\"pageSize\":5,\"sortBy\":\"category.name\","
                                                        + "\"search\":\"pdf\"}"));
        assertThat(page[0].path("content")).hasSize(5);
        assertThat(page[0].path("totalElements").asLong()).isGreaterThan(5);
        assertThat(sql).anyMatch(s -> s.contains("tool_definitions"));
        assertThat(sql)
                .noneMatch(s -> s.contains("definition_json") || s.contains("preset_options_json"));
    }

    @Test
    void categoryCountsFollowToolAndLinkChangesWithOneStampQuery() throws Exception {
        ToolDefinition tool =
                tools.findByIdAndIsDeletedFalse(UUID.fromString(toolId("merge-pdf"))).orElseThrow();
        ToolCategory target =
                categories.findByIsDeletedFalseOrderBySortOrderAsc().stream()
                        .filter(c -> c.getLevel() == 1)
                        .filter(c -> !c.getId().equals(tool.getSubcategory().getId()))
                        .filter(c -> links.findByToolIdAndCategoryId(tool.getId(), c.getId()).isEmpty())
                        .findFirst()
                        .orElseThrow();
        int start = total(target);
        // Unchanged data: the category list and one freshness query, no recount.
        assertThat(sqlOf(() -> total(target))).hasSize(2);

        ToolCategoryLink link = new ToolCategoryLink();
        link.setTool(tool);
        link.setCategory(target);
        ToolCategoryLink saved = links.saveAndFlush(link);
        try {
            assertThat(total(target)).isEqualTo(start + 1);
            jdbc.update(
                    "update tool_definitions set active = false, updated_at = current_timestamp"
                            + " where id = ?",
                    tool.getId());
            try {
                assertThat(total(target)).isEqualTo(start);
            } finally {
                jdbc.update(
                        "update tool_definitions set active = true, updated_at = current_timestamp"
                                + " where id = ?",
                        tool.getId());
            }
            assertThat(total(target)).isEqualTo(start + 1);
        } finally {
            links.deleteById(saved.getId());
        }
        assertThat(total(target)).isEqualTo(start);
    }

    private int total(ToolCategory c) {
        return tx.execute(s -> tree.load().counts(c.getId())[0]);
    }

    private JsonNode list(String request) {
        try {
            return body(
                            mvc.perform(
                                            admin(post("/api/v1/admin/tools/all"))
                                                    .contentType(MediaType.APPLICATION_JSON)
                                                    .content(request))
                                    .andReturn())
                    .path("data");
        } catch (Exception e) {
            throw new IllegalStateException(e);
        }
    }

    /** The statements Hibernate ran during the action. */
    private List<String> sqlOf(Runnable action) {
        Logger logger = (Logger) LoggerFactory.getLogger("org.hibernate.SQL");
        Level level = logger.getLevel();
        ListAppender<ILoggingEvent> appender = new ListAppender<>();
        appender.start();
        logger.addAppender(appender);
        logger.setLevel(Level.DEBUG);
        try {
            action.run();
        } finally {
            logger.setLevel(level);
            logger.detachAppender(appender);
        }
        return appender.list.stream().map(ILoggingEvent::getFormattedMessage).toList();
    }
}
