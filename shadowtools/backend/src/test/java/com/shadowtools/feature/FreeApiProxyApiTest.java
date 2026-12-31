package com.shadowtools.feature;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.fasterxml.jackson.databind.JsonNode;
import com.shadowtools.support.AbstractApiTest;
import org.junit.jupiter.api.Test;

/** The free-api proxy: login required, allow-listed paths, and a clean 503 when not configured. */
class FreeApiProxyApiTest extends AbstractApiTest {

    @Test
    void requiresLogin() throws Exception {
        mvc.perform(get("/api/v1/api-keys")).andExpect(status().isUnauthorized());
    }

    @Test
    void unconfiguredBridgeAnswers503WithEnvelope() throws Exception {
        JsonNode body =
                body(
                        mvc.perform(bearer(get("/api/v1/api-keys"), newUser().get("token")))
                                .andExpect(status().isServiceUnavailable())
                                .andReturn());
        assertThat(body.path("data").path("errorCode").asText()).isEqualTo("FREE_API_UNAVAILABLE");
    }

    @Test
    void pathsOutsideTheAllowListAre404() throws Exception {
        mvc.perform(bearer(get("/api/v1/api-keys/abc/secret"), newUser().get("token")))
                .andExpect(status().isNotFound());
    }
}
