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

/** Checks the XML hierarchy, translations, availability and reused tool placements. */
class XmlSeedApiTest extends AbstractApiTest {

    @Autowired
    private ClientManifestService clientManifest;

    @Test
    void xmlSeedMatchesManifestAndFrontendAvailability() throws Exception {
        JsonNode manifest = json.readTree(Files.readString(Path.of("../../docs/xml-tools-manifest.json")));
        JsonNode tools = manifest.path("tools");
        assertThat(tools).hasSize(106);
        Set<String> reused = new HashSet<>();
        manifest.path("reusedExisting").forEach(slug -> reused.add(slug.asText()));
        assertThat(reused).containsExactlyInAnyOrder("xml-to-json", "json-to-xml");

        assertThat(jdbc.queryForObject(
                "select count(*) from tool_definitions t join tool_categories s on s.id = t.subcategory_id where s.slug = 'xml-tools'",
                Integer.class)).isEqualTo(104);

        for (JsonNode tool : tools) {
            String slug = tool.path("slug").asText();
            if (reused.contains(slug)) {
                assertThat(jdbc.queryForObject(
                        "select count(*) from tool_category_links l join tool_definitions t on t.id = l.tool_id"
                                + " join tool_categories s on s.id = l.category_id"
                                + " where t.slug = ? and s.slug = 'xml-tools' and l.sort_order = ?",
                        Integer.class, slug, tool.path("order").asInt())).isEqualTo(1);
                continue;
            }

            var row = jdbc.queryForMap(
                    "select t.name, t.sort_order, t.strategy, t.status, t.engine_code,"
                            + " s.slug as subcategory_slug, d.slug as parent_slug from tool_definitions t"
                            + " join tool_categories s on s.id = t.subcategory_id"
                            + " join tool_categories d on d.id = t.category_id where t.slug = ?",
                    slug);
            assertThat(row.get("name")).isEqualTo(tool.path("name").asText());
            assertThat(row.get("sort_order")).isEqualTo(tool.path("order").asInt());
            assertThat(row.get("strategy")).isEqualTo("CLIENT_SIDE");
            assertThat(row.get("status")).isEqualTo(clientManifest.isAvailable(slug) ? "READY" : "ENGINE_UNAVAILABLE");
            assertThat(row.get("engine_code")).isEqualTo(slug);
            assertThat(row.get("subcategory_slug")).isEqualTo("xml-tools");
            assertThat(row.get("parent_slug")).isEqualTo("developer-tools");
            assertThat(jdbc.queryForList(
                    "select x.locale from tool_translations x join tool_definitions t on t.id = x.tool_id"
                            + " where t.slug = ? and x.name is not null and x.short_description is not null",
                    String.class, slug)).containsExactlyInAnyOrder("en", "kh");
        }
    }
}
