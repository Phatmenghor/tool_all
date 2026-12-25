package com.shadowtools.feature;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.options;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.fasterxml.jackson.databind.JsonNode;
import com.shadowtools.support.AbstractApiTest;
import java.util.Map;
import org.junit.jupiter.api.Test;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.MvcResult;

/** Sign-in lockout, the metrics endpoint and the CORS origin list. */
class SecurityHardeningApiTest extends AbstractApiTest {

    private MvcResult signIn(String email, String password) throws Exception {
        return mvc.perform(
                        post("/api/v1/auth/login")
                                .contentType(MediaType.APPLICATION_JSON)
                                .content(json.writeValueAsString(Map.of("email", email, "password", password))))
                .andReturn();
    }

    @Test
    void repeatedWrongPasswordsLockSignInEvenForTheRightPassword() throws Exception {
        String email = newUser().get("email");
        for (int i = 0; i < 5; i++) assertThat(signIn(email, "wrong-" + i).getResponse().getStatus()).isEqualTo(401);
        MvcResult locked = signIn(email, "UserPass123!");
        assertThat(locked.getResponse().getStatus()).isEqualTo(429);
        JsonNode data = body(locked).path("data");
        assertThat(data.path("errorCode").asText()).isEqualTo("LOGIN_LOCKED");
    }

    @Test
    void aSuccessfulSignInResetsTheFailureCount() throws Exception {
        String email = newUser().get("email");
        for (int round = 0; round < 2; round++) {
            for (int i = 0; i < 4; i++) assertThat(signIn(email, "wrong-" + i).getResponse().getStatus()).isEqualTo(401);
            assertThat(signIn(email, "UserPass123!").getResponse().getStatus()).isEqualTo(200);
        }
    }

    @Test
    void lockoutDoesNotRevealWhetherTheEmailExists() throws Exception {
        String email = "nobody-" + System.nanoTime() + "@example.com";
        for (int i = 0; i < 5; i++) assertThat(signIn(email, "x" + i).getResponse().getStatus()).isEqualTo(401);
        assertThat(signIn(email, "x").getResponse().getStatus()).isEqualTo(429);
    }

    @Test
    void metricsEndpointNeedsAnAdmin() throws Exception {
        int anonymous = mvc.perform(get("/actuator/prometheus")).andReturn().getResponse().getStatus();
        assertThat(anonymous).isIn(401, 403);
        String userToken = login(newUser().get("email"), "UserPass123!");
        int user = mvc.perform(bearer(get("/actuator/prometheus"), userToken)).andReturn().getResponse().getStatus();
        assertThat(user).isIn(401, 403);
        int admin = mvc.perform(admin(get("/actuator/prometheus"))).andReturn().getResponse().getStatus();
        assertThat(admin).isNotIn(401, 403);
    }

    @Test
    void onlyConfiguredOriginsPassCors() throws Exception {
        mvc.perform(
                        options("/api/v1/auth/login")
                                .header("Origin", "http://localhost:3000")
                                .header("Access-Control-Request-Method", "POST"))
                .andExpect(status().isOk());
        MvcResult stranger =
                mvc.perform(
                                options("/api/v1/auth/login")
                                        .header("Origin", "https://evil.example")
                                        .header("Access-Control-Request-Method", "POST"))
                        .andReturn();
        assertThat(stranger.getResponse().getStatus()).isEqualTo(403);
        assertThat(stranger.getResponse().getHeader("Access-Control-Allow-Origin")).isNull();
    }
}
