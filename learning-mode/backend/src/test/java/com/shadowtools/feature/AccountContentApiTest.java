package com.shadowtools.feature;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.fasterxml.jackson.databind.JsonNode;
import com.shadowtools.support.AbstractApiTest;
import org.junit.jupiter.api.Test;
import org.springframework.http.MediaType;

import java.util.Map;
import java.util.UUID;

class AccountContentApiTest extends AbstractApiTest {

    @Test
    void favoritesAreIdempotentAndPerUser() throws Exception {
        var u = newUser();
        var other = newUser();
        String id = toolId("merge-pdf");
        for (int i = 0; i < 2; i++) {
            JsonNode added =
                    body(mvc.perform(bearer(put("/api/v1/account/favorites/" + id), u.get("token")))
                                    .andExpect(status().isOk())
                                    .andReturn())
                            .path("data");
            assertThat(added.path("slug").asText()).isEqualTo("merge-pdf");
        }
        JsonNode mine =
                body(mvc.perform(bearer(get("/api/v1/account/favorites"), u.get("token")))
                                .andReturn())
                        .path("data");
        assertThat(mine).hasSize(1);
        assertThat(mine.get(0).path("slug").asText()).isEqualTo("merge-pdf");
        assertThat(
                        body(mvc.perform(
                                                bearer(
                                                        get("/api/v1/account/favorites"),
                                                        other.get("token")))
                                        .andReturn())
                                .path("data"))
                .isEmpty();
        jdbc.update("update favorite_tools set is_deleted = true where user_id = ? and tool_id = ?",
                UUID.fromString(u.get("id")), UUID.fromString(id));
        assertThat(body(mvc.perform(bearer(get("/api/v1/account/favorites"), u.get("token")))
                .andReturn()).path("data")).isEmpty();
        mvc.perform(bearer(put("/api/v1/account/favorites/" + id), u.get("token")))
                .andExpect(status().isOk());
        assertThat(body(mvc.perform(bearer(get("/api/v1/account/favorites"), u.get("token")))
                .andReturn()).path("data")).hasSize(1);
        mvc.perform(bearer(delete("/api/v1/account/favorites/" + id), u.get("token")))
                .andExpect(status().isOk());
        assertThat(
                        body(mvc.perform(bearer(get("/api/v1/account/favorites"), u.get("token")))
                                        .andReturn())
                                .path("data"))
                .isEmpty();
        mvc.perform(get("/api/v1/account/favorites")).andExpect(status().isUnauthorized());
        mvc.perform(
                        bearer(
                                put("/api/v1/account/favorites/" + UUID.randomUUID()),
                                u.get("token")))
                .andExpect(status().isNotFound());
    }

    @Test
    void publicSettingsExposeOnlyWhitelistedKeys() throws Exception {
        JsonNode s = body(mvc.perform(get("/api/v1/public/settings")).andReturn()).path("data");
        assertThat(s.has("ads.enabled")).isTrue();
        assertThat(s.size()).isEqualTo(4);
        mvc.perform(
                        admin(put("/api/v1/admin/settings/site.announcement"))
                                .contentType(MediaType.APPLICATION_JSON)
                                .content("{\"value\":\"Scheduled maintenance Sunday\"}"))
                .andExpect(status().isOk());
        assertThat(
                        body(mvc.perform(get("/api/v1/public/settings")).andReturn())
                                .path("data")
                                .path("site.announcement")
                                .asText())
                .isEqualTo("Scheduled maintenance Sunday");
        mvc.perform(
                        admin(put("/api/v1/admin/settings/site.announcement"))
                                .contentType(MediaType.APPLICATION_JSON)
                                .content("{\"value\":\"\"}"))
                .andExpect(status().isOk());
        mvc.perform(
                        admin(put("/api/v1/admin/settings/nope"))
                                .contentType(MediaType.APPLICATION_JSON)
                                .content("{\"value\":\"x\"}"))
                .andExpect(status().isNotFound());
    }

    @Test
    void authBasicsStillWork() throws Exception {
        var u = newUser();
        mvc.perform(bearer(get("/api/v1/users/profile"), u.get("token")))
                .andExpect(status().isOk());
        mvc.perform(
                        post("/api/v1/auth/login")
                                .contentType(MediaType.APPLICATION_JSON)
                                .content(
                                        json.writeValueAsString(
                                                Map.of(
                                                        "email",
                                                        ADMIN_EMAIL,
                                                        "password",
                                                        "bad-password"))))
                .andExpect(status().isUnauthorized());
        mvc.perform(admin(get("/actuator/health"))).andExpect(status().isOk());
    }
}
