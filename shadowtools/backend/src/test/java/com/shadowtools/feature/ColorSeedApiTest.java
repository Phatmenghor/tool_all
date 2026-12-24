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

/** Checks that Color Tools is re-parented under developer-tools with 13 groups, 389 tools, redirects and EN/KH translations. */
class ColorSeedApiTest extends AbstractApiTest {
    @Autowired private ClientManifestService clientManifest;

    private static String dbGroupSlug(String groupSlug) {
        return "learning-and-references".equals(groupSlug) ? "color-learning-and-references" : groupSlug;
    }

    @Test
    void colorSeedReparentsSubcategoryAndMatchesManifest() throws Exception {
        JsonNode manifest = json.readTree(Files.readString(Path.of("../../docs/color-tools-manifest.json")));
        JsonNode tools = manifest.path("tools");
        JsonNode legacyMoved = manifest.path("legacyMoved");
        assertThat(tools).hasSize(386);
        assertThat(legacyMoved).hasSize(3);

        // Subcategory re-parented under developer-tools at level 1, with old path recorded in category_slug_redirects.
        assertThat(jdbc.queryForObject(
                "select p.slug from tool_categories c join tool_categories p on p.id = c.parent_id where c.slug = 'color-tools'",
                String.class)).isEqualTo("developer-tools");
        assertThat(jdbc.queryForObject(
                "select new_path from category_slug_redirects where old_slug = 'images-design/color-tools'",
                String.class)).isEqualTo("developer-tools/color-tools");
        assertThat(jdbc.queryForObject(
                "select new_path from category_slug_redirects where old_slug = 'color-tools'",
                String.class)).isEqualTo("developer-tools/color-tools");

        Set<String> groups = new HashSet<>();
        for (JsonNode tool : tools) {
            String slug = tool.path("slug").asText();
            String group = dbGroupSlug(tool.path("groupSlug").asText());
            groups.add(group);
            assertSeededTool(slug, tool.path("name").asText(), group);
        }
        for (JsonNode tool : legacyMoved) {
            String slug = tool.path("slug").asText();
            String group = dbGroupSlug(tool.path("groupSlug").asText());
            groups.add(group);
            assertSeededTool(slug, tool.path("name").asText(), group);
        }

        assertThat(groups).hasSize(13);
        assertThat(jdbc.queryForList(
                "select g.slug from tool_categories g join tool_categories s on s.id = g.parent_id"
                        + " where s.slug = 'color-tools'",
                String.class)).containsExactlyInAnyOrderElementsOf(groups);

        JsonNode node = body(mvc.perform(post("/api/v1/public/categories/node")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"path\":[\"developer-tools\",\"color-tools\"],\"pageSize\":10}"))
                .andExpect(status().isOk()).andReturn()).path("data");
        assertThat(node.path("children")).hasSize(13);
        assertThat(node.path("tools").path("totalElements").asInt()).isEqualTo(389);
    }

    private void assertSeededTool(String slug, String expectedName, String expectedGroup) {
        var row = jdbc.queryForMap(
                "select t.id, t.name, t.strategy, t.status, t.engine_code,"
                        + " g.slug as group_slug, s.slug as subcategory_slug, d.slug as category_slug"
                        + " from tool_definitions t"
                        + " join tool_categories g on g.id = t.group_id"
                        + " join tool_categories s on s.id = t.subcategory_id"
                        + " join tool_categories d on d.id = t.category_id"
                        + " where t.slug = ?",
                slug);
        assertThat(clientManifest.isAvailable(slug)).as(slug).isTrue();
        assertThat(row.get("name")).as(slug).isEqualTo(expectedName);
        assertThat(row.get("strategy")).as(slug).isEqualTo("CLIENT_SIDE");
        assertThat(row.get("status")).as(slug).isEqualTo("READY");
        assertThat(row.get("engine_code")).as(slug).isEqualTo(slug);
        assertThat(row.get("group_slug")).as(slug).isEqualTo(expectedGroup);
        assertThat(row.get("subcategory_slug")).as(slug).isEqualTo("color-tools");
        assertThat(row.get("category_slug")).as(slug).isEqualTo("developer-tools");
        assertThat(jdbc.queryForList(
                "select x.locale from tool_translations x where x.tool_id = ?"
                        + " and x.name <> '' and x.short_description <> '' and not x.needs_review",
                String.class, row.get("id"))).as(slug).containsExactlyInAnyOrder("en", "kh");
    }
}
