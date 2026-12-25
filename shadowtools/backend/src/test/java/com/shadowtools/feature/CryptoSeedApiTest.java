package com.shadowtools.feature;

import static org.assertj.core.api.Assertions.assertThat;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.flywaydb.core.Flyway;
import org.springframework.core.io.ClassPathResource;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.datasource.DriverManagerDataSource;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.HashSet;
import java.util.Set;
import org.junit.jupiter.api.Test;

/** Checks that every crypto manifest tool is seeded, client-side, translated and placed under Encryption & Hashing. */
class CryptoSeedApiTest {

    @Test
    void postQuantumValidatorExamplesCarryTheKeyAndSignature() throws Exception {
        ObjectMapper json = new ObjectMapper();
        var datasource = new DriverManagerDataSource(
                "jdbc:h2:mem:pqExamples;MODE=PostgreSQL;DATABASE_TO_LOWER=TRUE;DEFAULT_NULL_ORDERING=HIGH;DB_CLOSE_DELAY=-1", "sa", "");
        Flyway.configure().dataSource(datasource).load().migrate();
        JdbcTemplate jdbc = new JdbcTemplate(datasource);
        for (String slug : new String[] {"ml-dsa-signature-validator", "slh-dsa-signature-validator"}) {
            String definition = jdbc.queryForObject("select definition_json from tool_definitions where slug = ?", String.class, slug);
            JsonNode examples = json.readTree(definition).path("workspace").path("examples");
            assertThat(examples.size()).as(slug + " examples").isEqualTo(2);
            for (JsonNode example : examples) {
                assertThat(example.path("options").path("publicKey").asText()).as(slug + " public key").isNotBlank();
                assertThat(example.path("options").path("signature").asText()).as(slug + " signature").isNotBlank();
            }
        }
    }

    @Test
    void cryptoSeedMatchesManifest() throws Exception {
        ObjectMapper json = new ObjectMapper();
        var datasource = new DriverManagerDataSource(
                "jdbc:h2:mem:cryptoSeed;MODE=PostgreSQL;DATABASE_TO_LOWER=TRUE;DEFAULT_NULL_ORDERING=HIGH;DB_CLOSE_DELAY=-1", "sa", "");
        Flyway.configure().dataSource(datasource).load().migrate();
        JdbcTemplate jdbc = new JdbcTemplate(datasource);
        Set<String> available = new HashSet<>();
        try (var stream = new ClassPathResource("category/client-manifest.json").getInputStream()) {
            json.readTree(stream).forEach(node -> available.add(node.asText()));
        }
        JsonNode manifest = json.readTree(Files.readString(Path.of("../../docs/crypto-tools-manifest.json")));
        JsonNode tools = manifest.path("tools");

        Set<String> groups = new HashSet<>();
        Set<String> placed = new HashSet<>();
        for (JsonNode tool : tools) {
            String requested = tool.path("slug").asText();
            String slug = switch (requested) {
                case "pem-to-der-converter" -> "pem-to-der";
                case "der-to-pem-converter" -> "der-to-pem";
                case "jwt-algorithm-inspector" -> "jwt-algorithm-validator";
                case "jwt-expiration-checker" -> "jwt-expiration-validator";
                case "jwt-security-reference" -> "jwt-security-best-practices";
                default -> requested;
            };
            groups.add(tool.path("groupSlug").asText());
            var row = jdbc.queryForMap(
                    "select t.id, t.strategy, t.status, t.engine_code from tool_definitions t where t.slug = ?", slug);
            assertThat(available.contains(slug)).as(slug).isTrue();
            assertThat(row.get("strategy")).as(slug).isEqualTo("CLIENT_SIDE");
            assertThat(row.get("status")).as(slug).isEqualTo("READY");
            assertThat(jdbc.queryForList(
                    "select x.locale from tool_translations x where x.tool_id = ? and x.name <> '' and x.short_description <> ''",
                    String.class, row.get("id"))).as(slug).contains("en", "kh");
            Integer inCrypto = jdbc.queryForObject(
                    "select (select count(*) from tool_definitions t join tool_categories s on s.id = t.subcategory_id"
                            + " where t.slug = ? and s.slug = 'security-tools')"
                            + " + (select count(*) from tool_category_links l join tool_definitions t on t.id = l.tool_id"
                            + " join tool_categories n on n.id = l.category_id left join tool_categories p on p.id = n.parent_id"
                            + " where t.slug = ? and (n.slug = 'security-tools' or p.slug = 'security-tools'))",
                    Integer.class, slug, slug);
            assertThat(inCrypto).as(slug + " is placed under Encryption & Hashing").isGreaterThan(0);
            placed.add(slug);
        }
        assertThat(groups).hasSize(15);
        assertThat(placed).hasSize(tools.size());
        assertThat(jdbc.queryForObject(
                "select count(*) from tool_categories g join tool_categories s on s.id = g.parent_id where s.slug = 'security-tools'",
                Integer.class)).isEqualTo(groups.size());
    }
}
