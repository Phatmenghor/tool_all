package com.shadowtools.free.features.sandbox;

import static org.assertj.core.api.Assertions.assertThat;

import com.fasterxml.jackson.databind.JsonNode;
import com.shadowtools.free.support.ApiTestSupport;
import java.util.Map;
import org.junit.jupiter.api.Test;

/** Restoring a default record and exporting a sandbox's personal data. */
class SandboxRestoreExportTest extends ApiTestSupport {

    @Test
    void restoreBringsBackTheDefaultRecordAndExportListsChanges() throws Exception {
        var key = newKey();
        String original = call("GET", "ecommerce/products/1").key(key.getSecret()).expect(200).path("data").path("name").asText();

        // Change a default record and create a new one
        call("PATCH", "ecommerce/products/1").key(key.getSecret()).body(Map.of("name", "Mine")).expect(200);
        assertThat(call("GET", "ecommerce/products/1").key(key.getSecret()).expect(200).path("data").path("name").asText()).isEqualTo("Mine");

        // The export shows the change
        JsonNode export = call("GET", "sandbox/export").key(key.getSecret()).expect(200).path("data");
        assertThat(export.path("records")).hasSize(1);
        assertThat(export.path("records").get(0).path("resource").asText()).isEqualTo("ecommerce/products");
        assertThat(export.path("records").get(0).path("record").path("name").asText()).isEqualTo("Mine");

        // Restoring brings the default back and empties the export
        JsonNode restored = call("POST", "sandbox/restore").key(key.getSecret()).body(Map.of("resource", "ecommerce/products", "id", 1)).expect(200).path("data");
        assertThat(restored.path("name").asText()).isEqualTo(original);
        assertThat(call("GET", "ecommerce/products/1").key(key.getSecret()).expect(200).path("data").path("name").asText()).isEqualTo(original);
        assertThat(call("GET", "sandbox/export").key(key.getSecret()).expect(200).path("data").path("records")).isEmpty();
    }

    @Test
    void restoreRefusesUnknownRecordsBadBodiesAndGuests() throws Exception {
        var key = newKey();

        call("POST", "sandbox/restore").key(key.getSecret()).body(Map.of("resource", "ecommerce/products", "id", 99999)).expect(404);
        call("POST", "sandbox/restore").key(key.getSecret()).body(Map.of("resource", "nope", "id", 1)).expect(404);
        call("POST", "sandbox/restore").key(key.getSecret()).body(Map.of("id", 1)).expect(400);
        call("POST", "sandbox/restore").body(Map.of("resource", "ecommerce/products", "id", 1)).expect(401);
        call("GET", "sandbox/export").expect(401);
    }
}
