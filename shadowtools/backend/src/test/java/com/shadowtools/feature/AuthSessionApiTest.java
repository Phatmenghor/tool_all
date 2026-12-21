package com.shadowtools.feature;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.fasterxml.jackson.databind.JsonNode;
import com.shadowtools.support.AbstractApiTest;
import java.util.Map;
import org.junit.jupiter.api.Test;
import org.springframework.http.MediaType;

/** Refresh and logout, plus the error envelope on bad input. */
class AuthSessionApiTest extends AbstractApiTest {

    private JsonNode loginBody(String email) throws Exception {
        return body(
                mvc.perform(
                                post("/api/v1/auth/login")
                                        .contentType(MediaType.APPLICATION_JSON)
                                        .content(
                                                json.writeValueAsString(
                                                        Map.of(
                                                                "email",
                                                                email,
                                                                "password",
                                                                "UserPass123!"))))
                        .andExpect(status().isOk())
                        .andReturn());
    }

    @Test
    void refreshIssuesNewTokensAndRejectsGarbage() throws Exception {
        String refresh =
                loginBody(newUser().get("email")).path("data").path("refreshToken").asText();

        JsonNode renewed =
                body(
                        mvc.perform(
                                        post("/api/v1/auth/refresh")
                                                .contentType(MediaType.APPLICATION_JSON)
                                                .content("{\"refreshToken\":\"" + refresh + "\"}"))
                                .andExpect(status().isOk())
                                .andReturn());
        assertThat(renewed.path("data").path("accessToken").asText()).isNotBlank();

        mvc.perform(
                        post("/api/v1/auth/refresh")
                                .contentType(MediaType.APPLICATION_JSON)
                                .content("{\"refreshToken\":\"not-a-token\"}"))
                .andExpect(status().isUnauthorized());
        mvc.perform(
                        post("/api/v1/auth/refresh")
                                .contentType(MediaType.APPLICATION_JSON)
                                .content("{}"))
                .andExpect(status().isBadRequest());
    }

    @Test
    void logoutRevokesTheAccessToken() throws Exception {
        String token = newUser().get("token");

        mvc.perform(bearer(post("/api/v1/auth/logout"), token)).andExpect(status().isOk());

        mvc.perform(bearer(post("/api/v1/auth/logout"), token))
                .andExpect(status().isUnauthorized());
    }

    @Test
    void loginValidationAndWrongPasswordUseTheErrorEnvelope() throws Exception {
        mvc.perform(
                        post("/api/v1/auth/login")
                                .contentType(MediaType.APPLICATION_JSON)
                                .content("{\"email\":\"nope\"}"))
                .andExpect(status().isBadRequest());
        JsonNode wrong =
                body(
                        mvc.perform(
                                        post("/api/v1/auth/login")
                                                .contentType(MediaType.APPLICATION_JSON)
                                                .content(
                                                        json.writeValueAsString(
                                                                Map.of(
                                                                        "email",
                                                                        ADMIN_EMAIL,
                                                                        "password",
                                                                        "bad"))))
                                .andExpect(status().isUnauthorized())
                                .andReturn());
        assertThat(wrong.path("success").asBoolean()).isFalse();
        assertThat(wrong.path("data").path("errorCode").asText()).isEqualTo("INVALID_CREDENTIALS");
        assertThat(wrong.toString()).doesNotContain("Exception").doesNotContain("at com.");
    }
}
