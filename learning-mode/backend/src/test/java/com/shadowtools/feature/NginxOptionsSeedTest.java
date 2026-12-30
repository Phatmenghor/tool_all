package com.shadowtools.feature;

import static org.assertj.core.api.Assertions.assertThat;

import com.fasterxml.jackson.databind.JsonNode;
import com.shadowtools.support.AbstractApiTest;
import java.nio.file.Files;
import java.nio.file.Path;
import org.junit.jupiter.api.Test;

/** Every Nginx tool in the engine export is seeded with the same input fields. */
class NginxOptionsSeedTest extends AbstractApiTest {

    @Test
    void seededNginxToolsHaveTheEngineFields() throws Exception {
        JsonNode specs = json.readTree(Files.readString(Path.of("../../docs/nginx-tool-specs.json")));
        assertThat(specs.size()).isGreaterThan(100);
        for (JsonNode spec : specs) {
            String slug = spec.path("slug").asText();
            String stored = jdbc.queryForObject(
                    "select definition_json from tool_definitions where slug = ?", String.class, slug);
            assertThat(json.readTree(stored).path("options")).as(slug).isEqualTo(spec.path("options"));
        }
    }
}
