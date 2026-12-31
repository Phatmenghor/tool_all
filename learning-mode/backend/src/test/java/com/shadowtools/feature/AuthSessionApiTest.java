package com.shadowtools.feature;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.Mockito.doThrow;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.fasterxml.jackson.databind.JsonNode;
import com.shadowtools.features.identity.auth.repository.AuthSessionRepository;
import com.shadowtools.support.AbstractApiTest;
import java.util.List;
import java.util.Map;
import java.util.concurrent.Callable;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.Executors;
import java.util.concurrent.TimeUnit;
import org.junit.jupiter.api.Test;
import org.springframework.dao.DataAccessResourceFailureException;
import org.springframework.data.redis.RedisConnectionFailureException;
import org.springframework.data.redis.core.StringRedisTemplate;
import org.springframework.http.MediaType;
import org.springframework.test.context.bean.override.mockito.MockitoSpyBean;
import org.springframework.test.web.servlet.MvcResult;
import org.springframework.test.web.servlet.ResultActions;

/** Refresh and logout, plus the error envelope on bad input. */
class AuthSessionApiTest extends AbstractApiTest {

    @MockitoSpyBean StringRedisTemplate redis;
    @MockitoSpyBean AuthSessionRepository sessions;

    private JsonNode loginBody(String email) throws Exception {
        return loginBody(email, "UserPass123!");
    }

    private JsonNode loginBody(String email, String password) throws Exception {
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
                                                                password))))
                        .andExpect(status().isOk())
                        .andReturn());
    }

    private ResultActions refresh(String token) throws Exception {
        return mvc.perform(post("/api/v1/auth/refresh")
                .contentType(MediaType.APPLICATION_JSON)
                .content(json.writeValueAsString(Map.of("refreshToken", token))));
    }

    private String access(JsonNode session) {
        return session.path("accessToken").asText();
    }

    private String refreshToken(JsonNode session) {
        return session.path("refreshToken").asText();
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
    void onlyOneConcurrentRefreshCanConsumeTheToken() throws Exception {
        String token = refreshToken(loginBody(newUser().get("email")).path("data"));
        CountDownLatch ready = new CountDownLatch(2);
        CountDownLatch start = new CountDownLatch(1);
        try (var executor = Executors.newVirtualThreadPerTaskExecutor()) {
            Callable<MvcResult> attempt = () -> {
                ready.countDown();
                assertThat(start.await(10, TimeUnit.SECONDS)).isTrue();
                return refresh(token).andReturn();
            };
            var first = executor.submit(attempt);
            var second = executor.submit(attempt);
            assertThat(ready.await(10, TimeUnit.SECONDS)).isTrue();
            start.countDown();
            var a = first.get(15, TimeUnit.SECONDS);
            var b = second.get(15, TimeUnit.SECONDS);
            assertThat(List.of(a.getResponse().getStatus(), b.getResponse().getStatus()))
                    .containsExactlyInAnyOrder(200, 401);
            JsonNode winner = body(a.getResponse().getStatus() == 200 ? a : b).path("data");
            assertThat(refreshToken(winner)).isNotBlank().isNotEqualTo(token);
            refresh(refreshToken(winner)).andExpect(status().isOk());
        }
    }

    @Test
    void logoutRevokesRotatedCredentialsButLeavesOtherSessionsActive() throws Exception {
        String email = newUser().get("email");
        JsonNode session = loginBody(email).path("data");
        JsonNode other = loginBody(email).path("data");
        JsonNode rotated = body(refresh(refreshToken(session)).andExpect(status().isOk()).andReturn())
                .path("data");

        mvc.perform(bearer(post("/api/v1/auth/logout"), access(session))).andExpect(status().isOk());
        mvc.perform(bearer(get("/api/v1/users/profile"), access(rotated)))
                .andExpect(status().isUnauthorized());
        refresh(refreshToken(rotated)).andExpect(status().isUnauthorized());
        refresh(refreshToken(other)).andExpect(status().isOk());
    }

    @Test
    void logoutPersistsRevocationDuringRedisOutage() throws Exception {
        JsonNode session = loginBody(newUser().get("email")).path("data");
        RedisConnectionFailureException offline = new RedisConnectionFailureException("Offline");
        doThrow(offline).when(redis).hasKey(anyString());
        doThrow(offline).when(redis).opsForValue();

        mvc.perform(bearer(post("/api/v1/auth/logout"), access(session))).andExpect(status().isOk());
        mvc.perform(bearer(get("/api/v1/users/profile"), access(session)))
                .andExpect(status().isUnauthorized());
        refresh(refreshToken(session)).andExpect(status().isUnauthorized());
    }

    @Test
    void logoutReportsFailureWhenRevocationCannotBeSaved() throws Exception {
        JsonNode session = loginBody(newUser().get("email")).path("data");
        doThrow(new DataAccessResourceFailureException("Offline")).when(sessions).revoke(any(), any());

        mvc.perform(bearer(post("/api/v1/auth/logout"), access(session)))
                .andExpect(status().isInternalServerError());
        mvc.perform(bearer(get("/api/v1/users/profile"), access(session)))
                .andExpect(status().isOk());
    }

    @Test
    void passwordChangeRevokesAllOlderSessions() throws Exception {
        String email = newUser().get("email");
        JsonNode first = loginBody(email).path("data");
        JsonNode second = loginBody(email).path("data");
        mvc.perform(bearer(post("/api/v1/users/change-password"), access(first))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(json.writeValueAsString(Map.of(
                                "currentPassword", "UserPass123!", "newPassword", "NewLocalPass123!"))))
                .andExpect(status().isOk());

        for (JsonNode session : List.of(first, second)) {
            mvc.perform(bearer(get("/api/v1/users/profile"), access(session)))
                    .andExpect(status().isUnauthorized());
            refresh(refreshToken(session)).andExpect(status().isUnauthorized());
        }
        loginBody(email, "NewLocalPass123!");
    }

    @Test
    void adminResetsGenerateDistinctPasswordsAndRevokeSessions() throws Exception {
        Map<String, String> user = newUser();
        JsonNode original = loginBody(user.get("email")).path("data");
        String first = resetPassword(user.get("id"));
        assertThat(first).isNotBlank();
        JsonNode temporary = loginBody(user.get("email"), first).path("data");
        String second = resetPassword(user.get("id"));

        assertThat(second).isNotBlank().isNotEqualTo(first);
        for (JsonNode session : List.of(original, temporary)) {
            mvc.perform(bearer(get("/api/v1/users/profile"), access(session)))
                    .andExpect(status().isUnauthorized());
            refresh(refreshToken(session)).andExpect(status().isUnauthorized());
        }
        loginBody(user.get("email"), second);
    }

    private String resetPassword(String userId) throws Exception {
        return body(mvc.perform(admin(post("/api/v1/admin/users/" + userId + "/reset-password")))
                .andExpect(status().isOk()).andReturn()).path("data").path("defaultPassword").asText();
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
