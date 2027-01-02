package com.shadowtools.feature;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.fasterxml.jackson.databind.JsonNode;
import com.shadowtools.support.AbstractApiTest;
import java.util.HashMap;
import java.util.Map;
import org.junit.jupiter.api.Test;

/** The admin health view: measured states only, for administrators only, without addresses. */
class AdminSystemHealthApiTest extends AbstractApiTest {

    private static final String HEALTH = "/api/v1/admin/dashboard/health";

    @Test
    void reportsEachServiceAsItReallyIs() throws Exception {
        String raw =
                mvc.perform(admin(get(HEALTH)))
                        .andExpect(status().isOk())
                        .andReturn()
                        .getResponse()
                        .getContentAsString();
        JsonNode data = json.readTree(raw).path("data");

        Map<String, String> states = new HashMap<>();
        for (JsonNode s : data.path("services")) states.put(s.path("key").asText(), s.path("status").asText());
        assertThat(states).containsEntry("backend", "UP").containsEntry("database", "UP");
        // The test profile points both services at a closed port.
        assertThat(states).containsEntry("freeApi", "DOWN").containsEntry("storage", "DOWN");
        assertThat(data.path("memory").path("totalBytes").asLong()).isPositive();
        assertThat(data.path("uptimeSeconds").asLong()).isNotNegative();
        assertThat(raw).doesNotContain("127.0.0.1").doesNotContain("jdbc:");
    }

    @Test
    void onlyAdministratorsMayRead() throws Exception {
        mvc.perform(get(HEALTH)).andExpect(status().isUnauthorized());
        var user = newUser();
        mvc.perform(bearer(get(HEALTH), user.get("token"))).andExpect(status().isForbidden());
    }
}
