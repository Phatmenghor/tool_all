package com.shadowtools.feature;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.fasterxml.jackson.databind.JsonNode;
import com.shadowtools.features.masterdata.component.ClientManifestService;
import com.shadowtools.support.AbstractApiTest;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.HashSet;
import java.util.LinkedHashMap;
import java.util.Map;
import java.util.Set;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.MediaType;

/** Checks identity, hierarchy, options, translation and public visibility for YAML Tools. */
class YamlSeedApiTest extends AbstractApiTest {
    @Autowired private ClientManifestService clientManifest;

    @Test
    void yamlSeedMatchesManifestAndKeepsExistingIdentities() throws Exception {
        JsonNode tools = json.readTree(Files.readString(Path.of("../../docs/yaml-tools-manifest.json"))).path("tools");
        assertThat(tools).hasSize(146);
        Map<String, Integer> groupCounts = new LinkedHashMap<>();
        Set<String> linked = new HashSet<>();
        for (JsonNode tool : tools) {
            String slug = tool.path("slug").asText();
            String manifestGroup = tool.path("groupSlug").asText();
            String reuse = tool.path("reuse").asText();
            int order = tool.path("order").asInt();
            var row = jdbc.queryForMap(
                    "select t.name, t.sort_order, t.strategy, t.status, t.engine_code,"
                            + " s.slug as subcategory_slug, g.slug as group_slug from tool_definitions t"
                            + " join tool_categories s on s.id = t.subcategory_id"
                            + " left join tool_categories g on g.id = t.group_id where t.slug = ?",
                    slug);
            assertThat(clientManifest.isAvailable(slug)).as(slug).isTrue();
            assertThat(row.get("engine_code")).as(slug).isEqualTo(slug);
            assertThat(row.get("strategy")).isEqualTo("CLIENT_SIDE");
            assertThat(row.get("status")).isEqualTo("READY");
            assertThat(jdbc.queryForList(
                    "select x.locale from tool_translations x join tool_definitions t on t.id = x.tool_id"
                            + " where t.slug = ? and x.name <> '' and x.short_description <> ''",
                    String.class, slug)).contains("en", "kh");
            if (reuse.equals("xml-tools-batch")) {
                assertThat(row.get("subcategory_slug")).isEqualTo("xml-tools");
                assertLink(slug, "yaml-conversion", order);
                linked.add(slug);
            } else {
                assertThat(row.get("subcategory_slug")).isEqualTo("yaml-tools");
                assertThat(row.get("sort_order")).isEqualTo(order);
                assertThat(row.get("group_slug")).isIn(manifestGroup, "yaml-" + manifestGroup);
                if (reuse.equals("existing")) assertLink(slug, "data-formats", order);
            }
            groupCounts.merge(manifestGroup, 1, Integer::sum);
        }
        assertThat(groupCounts).hasSize(11);
        assertThat(jdbc.queryForObject(
                "select count(*) from tool_definitions t join tool_categories s on s.id = t.subcategory_id where s.slug = 'yaml-tools' and t.is_deleted = false",
                Integer.class)).isEqualTo(144);
        JsonNode yaml = category("developer-tools", "yaml-tools");
        assertThat(yaml.path("children")).hasSize(11);
        for (JsonNode group : yaml.path("children")) {
            String groupSlug = group.path("slug").asText();
            String manifestGroup = groupSlug.replaceFirst("^yaml-", "");
            JsonNode page = category("developer-tools", "yaml-tools", groupSlug).path("tools");
            assertThat(page.path("totalElements").asInt()).as(groupSlug).isEqualTo(groupCounts.get(manifestGroup));
            if (manifestGroup.equals("conversion")) {
                Set<String> actual = new HashSet<>();
                page.path("content").forEach(tool -> {
                    if (tool.path("linked").asBoolean()) actual.add(tool.path("slug").asText());
                });
                assertThat(actual).isEqualTo(linked);
            }
        }
    }

    private void assertLink(String slug, String target, int order) {
        assertThat(jdbc.queryForObject(
                "select count(*) from tool_category_links l join tool_definitions t on t.id = l.tool_id"
                        + " join tool_categories n on n.id = l.category_id where t.slug = ? and n.slug = ? and l.sort_order = ?",
                Integer.class, slug, target, order)).isEqualTo(1);
    }

    private JsonNode category(String... path) throws Exception {
        String payload = json.writeValueAsString(Map.of("path", path, "pageSize", 100));
        return body(mvc.perform(post("/api/v1/public/categories/node")
                .contentType(MediaType.APPLICATION_JSON)
                .content(payload)).andExpect(status().isOk()).andReturn()).path("data");
    }
}
