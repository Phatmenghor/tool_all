package com.shadowtools.feature;

import static org.assertj.core.api.Assertions.assertThat;

import com.fasterxml.jackson.databind.JsonNode;
import com.shadowtools.features.masterdata.component.ClientManifestService;
import com.shadowtools.support.AbstractApiTest;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.HashSet;
import java.util.List;
import java.util.Set;
import java.util.stream.Collectors;
import org.flywaydb.core.Flyway;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;

/** Checks that every API Tools manifest entry is seeded (or linked from its owner family), client-side, translated and placed under API Tools. */
class ApiSeedApiTest extends AbstractApiTest {
    @Autowired private ClientManifestService clientManifest;
    @Autowired private Flyway flyway;

    @Test
    void apiSeedMatchesManifestAndPreservesLegacyTools() throws Exception {
        Set<String> scripts = java.util.Arrays.stream(flyway.info().applied())
                .map(m -> m.getScript())
                .collect(Collectors.toSet());
        JsonNode manifest = json.readTree(Files.readString(Path.of("../../docs/api-tools-manifest.json")));
        JsonNode tools = manifest.path("tools");
        assertThat(tools).hasSize(579);

        Set<String> groups = new HashSet<>();
        int checkedOwned = 0;
        int checkedExternal = 0;
        for (JsonNode tool : tools) {
            String slug = tool.path("slug").asText();
            groups.add(tool.path("groupSlug").asText());
            JsonNode also = tool.path("alsoInManifests");
            if (also.isArray() && !also.isEmpty()) {
                String owner = also.get(0).asText();
                boolean ownerApplied = switch (owner) {
                    case "xml" -> scripts.stream().anyMatch(n -> n.endsWith("__xml_tools.sql"));
                    case "encoding" -> scripts.stream().anyMatch(n -> n.endsWith("__encoding.sql"));
                    case "crypto" -> scripts.stream().anyMatch(n -> n.startsWith("V63__"));
                    case "jwt" -> scripts.stream().anyMatch(n -> n.endsWith("__jwt_tools.sql"));
                    default -> false;
                };
                if (!ownerApplied) continue;
                checkedExternal++;
            } else {
                checkedOwned++;
            }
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
                            + " where t.slug = ? and s.slug = 'api-tools')"
                            + " + (select count(*) from tool_category_links l join tool_definitions t on t.id = l.tool_id"
                            + " join tool_categories n on n.id = l.category_id left join tool_categories p on p.id = n.parent_id"
                            + " where t.slug = ? and (n.slug = 'api-tools' or p.slug = 'api-tools'))",
                    Integer.class, slug, slug);
            assertThat(placed).as(slug + " is placed under API Tools").isGreaterThan(0);
        }
        assertThat(checkedOwned).isEqualTo(569);
        assertThat(checkedExternal).isGreaterThanOrEqualTo(7);
        assertThat(groups).hasSize(21);
        assertThat(jdbc.queryForObject(
                "select count(*) from tool_categories g join tool_categories s on s.id = g.parent_id where s.slug = 'api-tools'",
                Integer.class)).isEqualTo(21);

        // Legacy 7 json-to-* tools remain in api-tools and are assigned to groups; free-api remains untouched in free-apis.
        for (String legacy : List.of(
                "json-to-curl", "json-to-form-data", "json-to-graphql", "json-to-html-form",
                "json-to-mock-api-response", "json-to-mongodb-document", "json-to-openapi")) {
            var row = jdbc.queryForMap(
                    "select s.slug as sub, g.slug as grp from tool_definitions t"
                            + " join tool_categories s on s.id = t.subcategory_id"
                            + " left join tool_categories g on g.id = t.group_id where t.slug = ?", legacy);
            assertThat(row.get("sub")).as(legacy).isEqualTo("api-tools");
            assertThat(row.get("grp")).as(legacy + " has group").isNotNull();
        }
        assertThat(jdbc.queryForObject(
                "select s.slug from tool_definitions t join tool_categories s on s.id = t.subcategory_id where t.slug = 'free-api'",
                String.class)).isEqualTo("free-apis");
    }
}
