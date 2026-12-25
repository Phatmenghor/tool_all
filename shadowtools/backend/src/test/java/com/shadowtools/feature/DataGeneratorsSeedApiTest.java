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
import java.util.Set;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.MediaType;

/** Checks that every Data Generators manifest tool is seeded, client-side, translated and reachable under data-generators. */
class DataGeneratorsSeedApiTest extends AbstractApiTest {
    @Autowired private ClientManifestService clientManifest;

    private static String dbGroupSlug(String groupSlug) {
        return groupSlug.startsWith("dg-") ? groupSlug : "dg-" + groupSlug;
    }

    @Test
    void dataGeneratorsSeedMatchesManifestAndLinksReusedTools() throws Exception {
        JsonNode manifest = json.readTree(Files.readString(Path.of("../../docs/data-generators-tools-manifest.json")));
        JsonNode tools = manifest.path("tools");
        assertThat(tools).hasSize(588);

        Set<String> groups = new HashSet<>();
        for (JsonNode tool : tools) {
            String slug = tool.path("slug").asText();
            String group = dbGroupSlug(tool.path("groupSlug").asText());
            groups.add(group);
            boolean legacy = "existing".equals(tool.path("reuse").asText());
            var row = jdbc.queryForMap(
                    "select t.id, t.name, t.strategy, t.status, t.engine_code,"
                            + " g.slug as group_slug, s.slug as subcategory_slug"
                            + " from tool_definitions t"
                            + " left join tool_categories g on g.id = t.group_id"
                            + " left join tool_categories s on s.id = t.subcategory_id"
                            + " where t.slug = ?",
                    slug);
            assertThat(clientManifest.isAvailable(slug)).as(slug).isTrue();
            assertThat(row.get("strategy")).as(slug).isEqualTo("CLIENT_SIDE");
            assertThat(row.get("status")).as(slug).isEqualTo("READY");
            assertThat(row.get("engine_code")).as(slug).isEqualTo(slug);
            if (!legacy) {
                assertThat(row.get("name")).as(slug).isEqualTo(tool.path("name").asText());
                assertThat(row.get("group_slug")).as(slug).isEqualTo(group);
                assertThat(row.get("subcategory_slug")).as(slug).isEqualTo("data-generators");
            }
            assertThat(jdbc.queryForList(
                            "select x.locale from tool_translations x where x.tool_id = ?"
                                    + " and x.name <> '' and x.short_description <> '' and not x.needs_review",
                            String.class, row.get("id")))
                    .as(slug)
                    .containsExactlyInAnyOrder("en", "kh");
        }

        assertThat(groups).hasSize(23);
        assertThat(jdbc.queryForList(
                        "select g.slug from tool_categories g join tool_categories s on s.id = g.parent_id"
                                + " where s.slug = 'data-generators'",
                        String.class))
                .containsExactlyInAnyOrderElementsOf(groups);

        // Reused and legacy tools are linked into every group that lists them, never duplicated.
        for (JsonNode link : manifest.path("links")) {
            assertThat(jdbc.queryForObject(
                            "select count(*) from tool_category_links l join tool_definitions t on t.id = l.tool_id"
                                    + " join tool_categories g on g.id = l.category_id"
                                    + " where t.slug = ? and g.slug = ?",
                            Integer.class, link.path("slug").asText(), dbGroupSlug(link.path("groupSlug").asText())))
                    .as(link.path("slug").asText())
                    .isLessThanOrEqualTo(1);
            assertThat(jdbc.queryForObject("select count(*) from tool_definitions where slug = ?", Integer.class,
                            link.path("slug").asText()))
                    .as(link.path("slug").asText())
                    .isEqualTo(1);
        }

        JsonNode node = body(mvc.perform(post("/api/v1/public/categories/node")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"path\":[\"developer-tools\",\"data-generators\"],\"pageSize\":10}"))
                .andExpect(status().isOk())
                .andReturn())
                .path("data");
        assertThat(node.path("children")).hasSize(23);
    }
}
