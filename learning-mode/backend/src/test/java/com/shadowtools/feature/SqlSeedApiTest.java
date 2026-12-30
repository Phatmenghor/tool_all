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

/** Checks that every SQL manifest tool is seeded, client-side, translated and placed under SQL Tools. */
class SqlSeedApiTest extends AbstractApiTest {
    @Autowired private ClientManifestService clientManifest;

    @Test
    void sqlSeedMatchesManifest() throws Exception {
        JsonNode manifest = json.readTree(Files.readString(Path.of("../../docs/sql-tools-manifest.json")));
        JsonNode tools = manifest.path("tools");
        assertThat(tools).hasSize(253);
        Set<String> groups = new HashSet<>();
        Set<String> placed = new HashSet<>();
        for (JsonNode tool : tools) {
            String slug = tool.path("existingSlug").asText(tool.path("slug").asText());
            groups.add(tool.path("groupSlug").asText());
            var row = jdbc.queryForMap(
                    "select t.id, t.strategy, t.status, t.engine_code from tool_definitions t where t.slug = ?", slug);
            assertThat(clientManifest.isAvailable(slug)).as(slug).isTrue();
            assertThat(row.get("strategy")).as(slug).isEqualTo("CLIENT_SIDE");
            assertThat(row.get("status")).as(slug).isEqualTo("READY");
            assertThat(jdbc.queryForList(
                    "select x.locale from tool_translations x where x.tool_id = ? and x.name <> '' and x.short_description <> ''",
                    String.class, row.get("id"))).as(slug).contains("en", "kh");
            Integer inSql = jdbc.queryForObject(
                    "select (select count(*) from tool_definitions t join tool_categories s on s.id = t.subcategory_id"
                            + " where t.slug = ? and s.slug = 'sql-tools')"
                            + " + (select count(*) from tool_category_links l join tool_definitions t on t.id = l.tool_id"
                            + " join tool_categories n on n.id = l.category_id left join tool_categories p on p.id = n.parent_id"
                            + " where t.slug = ? and (n.slug = 'sql-tools' or p.slug = 'sql-tools'))",
                    Integer.class, slug, slug);
            assertThat(inSql).as(slug + " is placed under SQL Tools").isGreaterThan(0);
            placed.add(slug);
        }
        assertThat(groups).hasSize(13);
        assertThat(placed).hasSize(253);
        assertThat(jdbc.queryForObject(
                "select count(*) from tool_categories g join tool_categories s on s.id = g.parent_id where s.slug = 'sql-tools'",
                Integer.class)).isEqualTo(13);
    }
}
