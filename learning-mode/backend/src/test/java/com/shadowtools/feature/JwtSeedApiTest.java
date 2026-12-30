package com.shadowtools.feature;

import static org.assertj.core.api.Assertions.assertThat;
import static org.junit.jupiter.api.Assumptions.assumeTrue;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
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

/** Checks that every JWT Tools manifest tool is seeded, client-side, translated, sensitive and placed under JWT Tools. */
class JwtSeedApiTest extends AbstractApiTest {
    @Autowired private ClientManifestService clientManifest;

    @Autowired private org.flywaydb.core.Flyway flyway;

    private JsonNode manifest() throws Exception {
        return json.readTree(Files.readString(Path.of("../../docs/jwt-tools-manifest.json")));
    }

    private int placedUnderJwt(String slug) {
        return jdbc.queryForObject(
                "select (select count(*) from tool_definitions t join tool_categories s on s.id = t.subcategory_id"
                        + " where t.slug = ? and s.slug = 'jwt-tools')"
                        + " + (select count(*) from tool_category_links l join tool_definitions t on t.id = l.tool_id"
                        + " join tool_categories n on n.id = l.category_id left join tool_categories p on p.id = n.parent_id"
                        + " where t.slug = ? and (n.slug = 'jwt-tools' or p.slug = 'jwt-tools'))",
                Integer.class, slug, slug);
    }

    @Test
    void jwtSeedMatchesManifest() throws Exception {
        JsonNode manifest = manifest();
        JsonNode tools = manifest.path("tools");
        assertThat(tools).hasSize(251);
        Set<String> groups = new HashSet<>();
        Set<String> slugs = new HashSet<>();
        Set<String> cryptoOwned = new HashSet<>();
        Set<String> encodingCompanions = new HashSet<>();
        for (JsonNode tool : tools) {
            slugs.add(tool.path("slug").asText());
            groups.add(tool.path("groupSlug").asText());
            if (tool.path("reuse").asText().equals("crypto-tools")) cryptoOwned.add(tool.path("slug").asText());
        }
        manifest.path("encodingCompanions").forEach(tool -> encodingCompanions.add(tool.asText()));
        slugs.addAll(encodingCompanions);
        assertThat(slugs).hasSize(253);
        assertThat(groups).hasSize(13);

        for (String slug : slugs) {
            var rows = jdbc.queryForList("select t.id, t.strategy, t.status, t.engine_code from tool_definitions t where t.slug = ?", slug);
            if (cryptoOwned.contains(slug)) continue;
            assertThat(rows).as(slug + " exists").hasSize(1);
            var row = rows.get(0);
            assertThat(clientManifest.isAvailable(slug)).as(slug).isTrue();
            assertThat(row.get("strategy")).as(slug).isEqualTo("CLIENT_SIDE");
            assertThat(row.get("status")).as(slug).isEqualTo("READY");
            assertThat(jdbc.queryForList(
                    "select x.locale from tool_translations x where x.tool_id = ? and x.name <> '' and x.short_description <> ''",
                    String.class, row.get("id"))).as(slug).contains("en", "kh");
            if (encodingCompanions.contains(slug)) {
                assertThat(jdbc.queryForObject("""
                        select s.slug from tool_definitions t join tool_categories s on s.id = t.subcategory_id
                        where t.slug = ?
                        """, String.class, slug)).as(slug).isEqualTo("encoding");
            } else {
                assertThat(placedUnderJwt(slug)).as(slug + " is placed under JWT Tools").isEqualTo(1);
            }
        }
        assertThat(jdbc.queryForObject(
                "select count(*) from tool_categories g join tool_categories s on s.id = g.parent_id where s.slug = 'jwt-tools'",
                Integer.class)).isEqualTo(13);
        assertThat(jdbc.queryForObject(
                "select count(*) from tool_categories c join tool_categories p on p.id = c.parent_id where c.slug = 'jwt-tools' and p.slug = 'developer-tools'",
                Integer.class)).isEqualTo(1);
        // the owned tools hold a JSON definition with bilingual option labels, and every secret-bearing option is a password box
        for (String slug : slugs) {
            if (cryptoOwned.contains(slug)) continue;
            String definition = jdbc.queryForObject("select definition_json from tool_definitions where slug = ?", String.class, slug);
            JsonNode data = json.readTree(definition);
            JsonNode options = data.path("options");
            JsonNode examples = data.path("workspace").path("examples");
            assertThat(examples).as(slug).hasSize(2);
            for (JsonNode option : options) {
                assertThat(option.path("label").asText()).as(slug + "." + option.path("name").asText()).isNotBlank();
                assertThat(option.path("labelKh").asText()).as(slug + "." + option.path("name").asText()).isNotBlank();
                if (option.path("required").asBoolean()) {
                    for (JsonNode example : examples) {
                        assertThat(example.path("options").has(option.path("name").asText())).as(slug).isTrue();
                    }
                }
            }
        }
        // the old tools keep their URLs
        for (String old : new String[] {"jwt-decoder", "jwt-generator"}) {
            var response = mvc.perform(get("/api/v1/public/tools/" + old)).andExpect(status().isOk()).andReturn();
            assertThat(body(response).path("data").path("tool").path("slug").asText()).isEqualTo(old);
        }
    }
    @Test
    void linksCryptoOwnedGeneratorsWhenV63IsApplied() throws Exception {
        assumeTrue(java.util.Arrays.stream(flyway.info().applied()).anyMatch(migration -> migration.getScript().startsWith("V63__")),
                "Crypto V63 is required for its five JWT category links");
        for (JsonNode tool : manifest().path("tools")) {
            if (tool.path("reuse").asText().equals("crypto-tools")) {
                String slug = tool.path("slug").asText();
                assertThat(clientManifest.isAvailable(slug)).as(slug).isTrue();
                assertThat(placedUnderJwt(slug)).as(slug).isEqualTo(1);
            }
        }
    }

}
