package com.shadowtools.free.features.management;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.node.ObjectNode;
import com.shadowtools.free.support.ApiTestSupport;
import java.util.Map;
import org.junit.jupiter.api.Test;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.ResultActions;
import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

/** The bridge-protected /internal/settings endpoints. */
class SettingsEndpointsTest extends ApiTestSupport {
    JsonNode read() throws Exception {
        var text =
                mvc.perform(
                                get("/internal/settings")
                                        .header("X-Account", "admin")
                                        .header("X-Service-Token", web.getBridge()))
                        .andExpect(status().isOk())
                        .andReturn()
                        .getResponse()
                        .getContentAsString();
        return JSON.readTree(text);
    }

    ResultActions save(Object body, String token) throws Exception {
        return mvc.perform(
                put("/internal/settings")
                        .header("X-Account", "admin")
                        .header("X-Service-Token", token)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(JSON.writeValueAsString(body)));
    }

    @Test
    void readReturnsPolicyAndCounters() throws Exception {
        JsonNode settings = read();
        assertThat(settings.path("policy").has("max_days")).isTrue();
        assertThat(settings.has("keys")).isTrue();
        assertThat(settings.has("uploads")).isTrue();
    }

    @Test
    void readWithoutBridgeTokenIsUnauthorized() throws Exception {
        mvc.perform(get("/internal/settings"))
                .andExpect(status().isUnauthorized())
                .andExpect(jsonPath("$.errorCode").value("ACCOUNT_REQUIRED"));
        mvc.perform(
                        get("/internal/settings")
                                .header("X-Account", "admin")
                                .header("X-Service-Token", "wrong"))
                .andExpect(status().isUnauthorized());
    }

    @Test
    void saveUpdatesPolicyAndRejectsInvalidBodies() throws Exception {
        ObjectNode policy = (ObjectNode) read().path("policy").deepCopy();
        policy.put("max_keys", 7);
        save(policy, web.getBridge())
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.policy.max_keys").value(7));
        policy.put("max_keys", 5);
        save(policy, web.getBridge()).andExpect(status().isOk());

        save(Map.of("max_keys", 1), web.getBridge())
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.errorCode").value("VALIDATION_FAILED"));
        policy.put("max_days", 91);
        save(policy, web.getBridge()).andExpect(status().isBadRequest());
        policy.put("max_days", 90);
        policy.put("movie", "yes");
        save(policy, web.getBridge()).andExpect(status().isBadRequest());
        policy.put("movie", true);
        save(policy, "wrong").andExpect(status().isUnauthorized());
    }
}
