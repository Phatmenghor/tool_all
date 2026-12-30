package com.shadowtools.feature;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.fasterxml.jackson.databind.JsonNode;
import com.shadowtools.support.AbstractApiTest;
import java.util.Map;
import org.junit.jupiter.api.Test;
import org.springframework.http.MediaType;

/** Admin user and role management: success, validation, conflict, not-found and 401/403. */
class AdminUserRoleApiTest extends AbstractApiTest {

    private String roleBody(String code) throws Exception {
        return json.writeValueAsString(Map.of("code", code, "name", "Role " + code));
    }

    @Test
    void roleCrudAndErrors() throws Exception {
        String base = "R" + uid();
        String code = base + "X".repeat(50 - base.length());
        JsonNode created =
                body(mvc.perform(
                                        admin(post("/api/v1/admin/roles"))
                                                .contentType(MediaType.APPLICATION_JSON)
                                                .content(roleBody(code)))
                                .andExpect(status().isCreated())
                                .andReturn())
                        .path("data");
        String id = created.path("id").asText();

        mvc.perform(
                        admin(post("/api/v1/admin/roles"))
                                .contentType(MediaType.APPLICATION_JSON)
                                .content(roleBody(code)))
                .andExpect(status().isConflict());
        mvc.perform(
                        admin(post("/api/v1/admin/roles"))
                                .contentType(MediaType.APPLICATION_JSON)
                                .content("{\"code\":\"x\",\"name\":\"\"}"))
                .andExpect(status().isBadRequest());

        mvc.perform(
                        admin(put("/api/v1/admin/roles/" + id))
                                .contentType(MediaType.APPLICATION_JSON)
                                .content("{\"name\":\"Renamed\"}"))
                .andExpect(status().isOk());
        assertThat(
                        body(mvc.perform(admin(get("/api/v1/admin/roles"))).andReturn())
                                .path("data")
                                .toString())
                .contains("Renamed");
        mvc.perform(
                        admin(post("/api/v1/admin/roles/all"))
                                .contentType(MediaType.APPLICATION_JSON)
                                .content("{}"))
                .andExpect(status().isOk());

        mvc.perform(admin(delete("/api/v1/admin/roles/" + id))).andExpect(status().isOk());
        mvc.perform(admin(delete("/api/v1/admin/roles/" + id))).andExpect(status().isNotFound());
        mvc.perform(admin(post("/api/v1/admin/roles"))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(roleBody(code)))
                .andExpect(status().isCreated());
    }

    @Test
    void rolesAreAdminOnly() throws Exception {
        mvc.perform(get("/api/v1/admin/roles")).andExpect(status().isUnauthorized());
        mvc.perform(bearer(get("/api/v1/admin/roles"), newUser().get("token")))
                .andExpect(status().isForbidden());
    }

    @Test
    void userLifecycle() throws Exception {
        String email = "managed-" + uid() + "@test.local";
        String payload =
                json.writeValueAsString(
                        Map.of(
                                "email",
                                email,
                                "fullName",
                                "Managed",
                                "password",
                                "UserPass123!",
                                "role",
                                "USER"));
        JsonNode created =
                body(mvc.perform(
                                        admin(post("/api/v1/admin/users"))
                                                .contentType(MediaType.APPLICATION_JSON)
                                                .content(payload))
                                .andExpect(status().isCreated())
                                .andReturn())
                        .path("data");
        String id = created.path("id").asText();

        mvc.perform(
                        admin(post("/api/v1/admin/users"))
                                .contentType(MediaType.APPLICATION_JSON)
                                .content(payload))
                .andExpect(status().isConflict());
        mvc.perform(
                        admin(post("/api/v1/admin/users"))
                                .contentType(MediaType.APPLICATION_JSON)
                                .content("{\"email\":\"bad\"}"))
                .andExpect(status().isBadRequest());

        mvc.perform(
                        admin(post("/api/v1/admin/users/all"))
                                .contentType(MediaType.APPLICATION_JSON)
                                .content("{}"))
                .andExpect(status().isOk());
        mvc.perform(
                        admin(put("/api/v1/admin/users/" + id))
                                .contentType(MediaType.APPLICATION_JSON)
                                .content("{\"fullName\":\"Changed\"}"))
                .andExpect(status().isOk());
        mvc.perform(admin(post("/api/v1/admin/users/" + id + "/reset-password")))
                .andExpect(status().isOk());
        mvc.perform(admin(delete("/api/v1/admin/users/" + id))).andExpect(status().isOk());
        mvc.perform(admin(get("/api/v1/admin/users/" + id))).andExpect(status().isNotFound());
    }

    @Test
    void usersAreAdminOnly() throws Exception {
        mvc.perform(
                        post("/api/v1/admin/users/all")
                                .contentType(MediaType.APPLICATION_JSON)
                                .content("{}"))
                .andExpect(status().isUnauthorized());
        mvc.perform(
                        bearer(post("/api/v1/admin/users/all"), newUser().get("token"))
                                .contentType(MediaType.APPLICATION_JSON)
                                .content("{}"))
                .andExpect(status().isForbidden());
    }
}
