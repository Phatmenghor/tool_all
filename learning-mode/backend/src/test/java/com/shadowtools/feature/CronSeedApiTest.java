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
import java.util.List;
import java.util.Set;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.MediaType;

/** The third reused tool (docker-scheduled-cleanup-generator) is created by the Docker seed (V74), so this test needs V74 to have run before V75, which Flyway guarantees.
 * Checks that every Cron Tools manifest tool is seeded, client-side, translated and placed under developer-tools / cron-tools, and that reused tools are linked. */
class CronSeedApiTest extends AbstractApiTest {
    @Autowired private ClientManifestService clientManifest;

    private static final Path MANIFEST = Path.of("../../docs/cron-tools-manifest.json");

    private static String dbGroupSlug(String groupSlug) {
        return groupSlug.startsWith("cron") ? groupSlug : "cron-" + groupSlug;
    }

    private JsonNode manifest() throws Exception {
        return json.readTree(Files.readString(MANIFEST));
    }

    @Test
    void manifestHasTheExpectedShape() throws Exception {
        JsonNode manifest = manifest();
        assertThat(manifest.path("category").asText()).isEqualTo("developer-tools");
        assertThat(manifest.path("subcategory").asText()).isEqualTo("cron-tools");
        assertThat(manifest.path("tools")).hasSize(567);
        assertThat(manifest.path("groups")).hasSize(21);
        assertThat(manifest.path("links")).hasSize(3);
        assertThat(manifest.path("reusedExisting")).hasSize(3);

        Set<String> slugs = new HashSet<>();
        Set<String> groups = new HashSet<>();
        manifest.path("groups").forEach(g -> groups.add(g.path("slug").asText()));
        for (JsonNode tool : manifest.path("tools")) {
            assertThat(slugs.add(tool.path("slug").asText())).as("duplicate slug " + tool.path("slug").asText()).isTrue();
            assertThat(groups).contains(tool.path("groupSlug").asText());
            assertThat(tool.path("mode").asText()).isEqualTo("client");
        }
        // A reused tool is never also listed as a new tool.
        manifest.path("reusedExisting").forEach(slug -> assertThat(slugs).doesNotContain(slug.asText()));
    }

    @Test
    void cronToolsSeedMatchesManifestAndLinksReusedTools() throws Exception {
        JsonNode manifest = manifest();
        JsonNode tools = manifest.path("tools");

        Set<String> groups = new HashSet<>();
        for (JsonNode tool : tools) {
            String slug = tool.path("slug").asText();
            String group = dbGroupSlug(tool.path("groupSlug").asText());
            groups.add(group);
            var row = jdbc.queryForMap(
                    "select t.id, t.name, t.strategy, t.status, t.engine_code, t.definition_json,"
                            + " g.slug as group_slug, s.slug as subcategory_slug, d.slug as category_slug"
                            + " from tool_definitions t"
                            + " left join tool_categories g on g.id = t.group_id"
                            + " left join tool_categories s on s.id = t.subcategory_id"
                            + " left join tool_categories d on d.id = t.category_id"
                            + " where t.slug = ?",
                    slug);
            assertThat(clientManifest.isAvailable(slug)).as(slug).isTrue();
            assertThat(row.get("strategy")).as(slug).isEqualTo("CLIENT_SIDE");
            assertThat(row.get("status")).as(slug).isEqualTo("READY");
            assertThat(row.get("engine_code")).as(slug).isEqualTo(slug);
            assertThat(row.get("name")).as(slug).isEqualTo(tool.path("name").asText());
            assertThat(row.get("group_slug")).as(slug).isEqualTo(group);
            assertThat(row.get("subcategory_slug")).as(slug).isEqualTo("cron-tools");
            assertThat(row.get("category_slug")).as(slug).isEqualTo("developer-tools");
            // Every tool carries its options and two workspace examples in the definition.
            JsonNode definition = json.readTree(String.valueOf(row.get("definition_json")));
            assertThat(definition.path("workspace").path("examples")).as(slug).hasSize(2);
            assertThat(jdbc.queryForList(
                            "select x.locale from tool_translations x where x.tool_id = ?"
                                    + " and x.name <> '' and x.short_description <> '' and not x.needs_review",
                            String.class, row.get("id")))
                    .as(slug)
                    .containsExactlyInAnyOrder("en", "kh");
        }

        // No duplicate slugs in the whole catalog.
        assertThat(jdbc.queryForList("select slug from tool_definitions group by slug having count(*) > 1", String.class))
                .isEmpty();

        assertThat(groups).hasSize(21);
        assertThat(jdbc.queryForList(
                        "select g.slug from tool_categories g join tool_categories s on s.id = g.parent_id"
                                + " where s.slug = 'cron-tools'",
                        String.class))
                .containsExactlyInAnyOrderElementsOf(groups);
        // Group and subcategory names exist in English and Khmer.
        assertThat(jdbc.queryForObject(
                        "select count(*) from tool_categories c join category_translations t on t.category_id = c.id"
                                + " where (c.slug = 'cron-tools' or c.parent_id = (select id from tool_categories where slug = 'cron-tools'))"
                                + " and t.name <> '' and t.description <> '' and not t.needs_review",
                        Integer.class))
                .isEqualTo(2 * 22);

        // The subcategory sits directly under developer-tools.
        assertThat(jdbc.queryForObject(
                        "select p.slug from tool_categories c join tool_categories p on p.id = c.parent_id where c.slug = 'cron-tools'",
                        String.class))
                .isEqualTo("developer-tools");

        // Reused tools are linked into every group that lists them, exactly once, and keep their own home (never moved or duplicated).
        for (JsonNode link : manifest.path("links")) {
            String slug = link.path("slug").asText();
            assertThat(jdbc.queryForObject(
                            "select count(*) from tool_category_links l join tool_definitions t on t.id = l.tool_id"
                                    + " join tool_categories g on g.id = l.category_id"
                                    + " where t.slug = ? and g.slug = ?",
                            Integer.class, slug, dbGroupSlug(link.path("groupSlug").asText())))
                    .as(slug)
                    .isEqualTo(1);
            assertThat(jdbc.queryForObject("select count(*) from tool_definitions where slug = ?", Integer.class, slug))
                    .as(slug)
                    .isEqualTo(1);
            assertThat(jdbc.queryForObject(
                            "select s.slug from tool_definitions t join tool_categories s on s.id = t.subcategory_id where t.slug = ?",
                            String.class, slug))
                    .as(slug)
                    .isNotEqualTo("cron-tools");
            assertThat(clientManifest.isAvailable(slug)).as(slug).isTrue();
        }

        JsonNode node = body(mvc.perform(post("/api/v1/public/categories/node")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"path\":[\"developer-tools\",\"cron-tools\"],\"pageSize\":10}"))
                .andExpect(status().isOk())
                .andReturn())
                .path("data");
        assertThat(node.path("children")).hasSize(21);
    }

    @Test
    void groupCountsEqualNewToolsPlusLinks() throws Exception {
        JsonNode manifest = manifest();
        for (JsonNode group : manifest.path("groups")) {
            String slug = group.path("slug").asText();
            long created = 0;
            for (JsonNode tool : manifest.path("tools")) if (tool.path("groupSlug").asText().equals(slug)) created++;
            long linked = 0;
            for (JsonNode link : manifest.path("links")) if (link.path("groupSlug").asText().equals(slug)) linked++;
            assertThat(created + linked).as(slug).isEqualTo(group.path("count").asLong());
            List<Integer> placed = jdbc.queryForList(
                    "select count(*) from tool_definitions t join tool_categories g on g.id = t.group_id where g.slug = ?",
                    Integer.class, dbGroupSlug(slug));
            assertThat(placed.get(0).longValue()).as(slug).isEqualTo(created);
        }
    }
}
