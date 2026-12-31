package com.shadowtools.feature;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.fasterxml.jackson.databind.JsonNode;
import com.shadowtools.features.catalog.masterdata.component.ClientManifestService;
import com.shadowtools.support.AbstractApiTest;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.HashSet;
import java.util.Set;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.MediaType;

/** Checks that every UUID & ID Generators manifest tool is seeded, client-side, translated and placed under uuid-id-generators. */
class UuidSeedApiTest extends AbstractApiTest {
    @Autowired private ClientManifestService clientManifest;

    @Test
    void uuidSeedMatchesManifestAndLinksReusedTools() throws Exception {
        JsonNode manifest = json.readTree(Files.readString(Path.of("../../docs/uuid-tools-manifest.json")));
        JsonNode tools = manifest.path("tools");
        assertThat(tools).hasSize(280);

        for (JsonNode tool : tools) {
            String slug = tool.path("slug").asText();
            var row = jdbc.queryForMap(
                    "select t.id, t.name, t.sort_order, t.strategy, t.status, t.engine_code,"
                            + " s.slug as subcategory_slug, d.slug as category_slug"
                            + " from tool_definitions t"
                            + " join tool_categories s on s.id = t.subcategory_id"
                            + " join tool_categories d on d.id = t.category_id"
                            + " where t.slug = ?",
                    slug);
            assertThat(clientManifest.isAvailable(slug)).as(slug).isTrue();
            assertThat(row.get("name")).as(slug).isEqualTo(tool.path("name").asText());
            assertThat(((Number) row.get("sort_order")).intValue()).as(slug).isEqualTo(tool.path("order").asInt());
            assertThat(row.get("strategy")).as(slug).isEqualTo("CLIENT_SIDE");
            assertThat(row.get("status")).as(slug).isEqualTo("READY");
            assertThat(row.get("engine_code")).as(slug).isEqualTo(slug);
            assertThat(row.get("subcategory_slug")).as(slug).isEqualTo("uuid-id-generators");
            assertThat(row.get("category_slug")).as(slug).isEqualTo("developer-tools");
            assertThat(jdbc.queryForList(
                    "select x.locale from tool_translations x where x.tool_id = ?"
                            + " and x.name <> '' and x.short_description <> '' and not x.needs_review",
                    String.class, row.get("id"))).as(slug).containsExactlyInAnyOrder("en", "kh");
        }

        // Existing uuid-generator keeps working and lives under uuid-id-generators via V67.
        assertThat(jdbc.queryForObject(
                "select s.slug from tool_definitions t join tool_categories s on s.id = t.subcategory_id where t.slug = 'uuid-generator'",
                String.class)).isEqualTo("uuid-id-generators");

        // Reused tools are linked into the UUID subcategory, never duplicated.
        for (String reused : new String[] {"sql-uuid-generator", "password-generator"}) {
            assertThat(jdbc.queryForObject(
                    "select count(*) from tool_category_links l join tool_definitions t on t.id = l.tool_id"
                            + " join tool_categories s on s.id = l.category_id"
                            + " where t.slug = ? and s.slug = 'uuid-id-generators'",
                    Integer.class, reused)).as(reused).isEqualTo(1);
        }

        JsonNode node = body(mvc.perform(post("/api/v1/public/categories/node")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"path\":[\"developer-tools\",\"uuid-id-generators\"],\"pageSize\":10}"))
                .andExpect(status().isOk()).andReturn()).path("data");
        assertThat(node.path("children")).isEmpty();
        assertThat(node.path("tools").path("totalElements").asInt()).isEqualTo(283);
    }
}
