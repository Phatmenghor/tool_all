package com.shadowtools.support;

import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.junit.jupiter.api.BeforeEach;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.context.annotation.Import;
import org.springframework.http.MediaType;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.MvcResult;
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder;

import java.util.Map;
import java.util.UUID;

/**
 * Full-stack tests: real Spring context + Flyway schema (H2 PostgreSQL mode) + real JWT security.
 */
@SpringBootTest
@AutoConfigureMockMvc
@ActiveProfiles("test")
@Import(InMemoryRedisConfig.class)
public abstract class AbstractApiTest {

    public static final String ADMIN_EMAIL = "phatmenghor19@gmail.com";
    public static final String ADMIN_PASSWORD = "88889999";

    @Autowired protected MockMvc mvc;
    @Autowired protected ObjectMapper json;
    @Autowired protected org.springframework.jdbc.core.JdbcTemplate jdbc;
    protected String adminToken;

    @BeforeEach
    void signInAdmin() throws Exception {
        if (adminToken == null) adminToken = login(ADMIN_EMAIL, ADMIN_PASSWORD);
    }

    protected String login(String email, String password) throws Exception {
        return login("/api/v1/auth/login", email, password);
    }

    protected String login(String path, String email, String password) throws Exception {
        MvcResult r =
                mvc.perform(
                                post(path)
                                        .contentType(MediaType.APPLICATION_JSON)
                                        .content(
                                                json.writeValueAsString(
                                                        Map.of(
                                                                "email",
                                                                email,
                                                                "password",
                                                                password))))
                        .andReturn();
        return json.readTree(r.getResponse().getContentAsString())
                .path("data")
                .path("accessToken")
                .asText();
    }

    protected Map<String, String> newUser() throws Exception {
        String email = "user-" + UUID.randomUUID() + "@test.local";
        mvc.perform(
                post("/api/v1/auth/register")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(
                                json.writeValueAsString(
                                        Map.of(
                                                "email",
                                                email,
                                                "fullName",
                                                "Test User",
                                                "password",
                                                "UserPass123!"))));
        MvcResult r =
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
                        .andReturn();
        JsonNode d = json.readTree(r.getResponse().getContentAsString()).path("data");
        return Map.of(
                "token",
                d.path("accessToken").asText(),
                "id",
                d.path("user").path("id").asText(),
                "email",
                email);
    }

    protected <T extends MockHttpServletRequestBuilder> T admin(T b) {
        return bearer(b, adminToken);
    }

    @SuppressWarnings("unchecked")
    protected <T extends MockHttpServletRequestBuilder> T bearer(T b, String token) {
        return (T) b.header("Authorization", "Bearer " + token);
    }

    protected JsonNode body(MvcResult r) throws Exception {
        return json.readTree(r.getResponse().getContentAsString());
    }

    protected String uid() {
        return UUID.randomUUID().toString().substring(0, 8);
    }

    /** Finds a tool's id through the admin API. */
    protected String toolId(String slug) throws Exception {
        MvcResult r =
                mvc.perform(
                                admin(post("/api/v1/admin/tools/all"))
                                        .contentType(MediaType.APPLICATION_JSON)
                                        .content(
                                                json.writeValueAsString(
                                                        Map.of("search", slug, "pageSize", 50))))
                        .andReturn();
        for (JsonNode n : body(r).path("data").path("content"))
            if (n.path("slug").asText().equals(slug)) return n.path("id").asText();
        throw new IllegalStateException("tool not found: " + slug);
    }
}
