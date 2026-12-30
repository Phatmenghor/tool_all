package com.shadowtools.feature;

import static org.assertj.core.api.Assertions.assertThat;

import com.fasterxml.jackson.databind.JsonNode;
import com.shadowtools.features.masterdata.component.ClientManifestService;
import com.shadowtools.support.AbstractApiTest;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.HashSet;
import java.util.Set;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;

/** Checks that every Encoding manifest tool is seeded, client-side, translated and placed under Encoding & Decoding. */
class EncodingSeedApiTest extends AbstractApiTest {
    @Autowired private ClientManifestService clientManifest;

    @Test
    void encodingSeedMatchesManifest() throws Exception {
        JsonNode manifest = json.readTree(Files.readString(Path.of("../../docs/encoding-tools-manifest.json")));
        JsonNode tools = manifest.path("tools");
        assertThat(tools).hasSize(268);
        Set<String> groups = new HashSet<>();
        int seeded = 0;
        for (JsonNode tool : tools) {
            String slug = tool.path("slug").asText();
            groups.add(tool.path("groupSlug").asText());
            if (tool.path("reuse").asText().equals("jwt-tools")) continue; // owned and seeded by JWT Tools
            seeded++;
            var rows = jdbc.queryForList("select t.id, t.strategy, t.status, t.engine_code from tool_definitions t where t.slug = ?", slug);
            assertThat(rows).as(slug + " exists").hasSize(1);
            var row = rows.get(0);
            assertThat(clientManifest.isAvailable(slug)).as(slug).isTrue();
            assertThat(row.get("strategy")).as(slug).isEqualTo("CLIENT_SIDE");
            assertThat(row.get("status")).as(slug).isEqualTo("READY");
            assertThat(jdbc.queryForList(
                    "select x.locale from tool_translations x where x.tool_id = ? and x.name <> '' and x.short_description <> ''",
                    String.class, row.get("id"))).as(slug).contains("en", "kh");
            Integer placed = jdbc.queryForObject(
                    "select (select count(*) from tool_definitions t join tool_categories s on s.id = t.subcategory_id"
                            + " where t.slug = ? and s.slug = 'encoding')"
                            + " + (select count(*) from tool_category_links l join tool_definitions t on t.id = l.tool_id"
                            + " join tool_categories n on n.id = l.category_id left join tool_categories p on p.id = n.parent_id"
                            + " where t.slug = ? and (n.slug = 'encoding' or p.slug = 'encoding'))",
                    Integer.class, slug, slug);
            assertThat(placed).as(slug + " is placed under Encoding & Decoding").isGreaterThan(0);
        }
        assertThat(seeded).isEqualTo(263);
        assertThat(groups).hasSize(12);
        assertThat(jdbc.queryForObject(
                "select count(*) from tool_categories g join tool_categories s on s.id = g.parent_id where s.slug = 'encoding'",
                Integer.class)).isEqualTo(12);
    }
}
