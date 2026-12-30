package com.shadowtools.feature;

import static com.shadowtools.support.AbstractApiTest.ADMIN_EMAIL;
import static com.shadowtools.support.AbstractApiTest.ADMIN_PASSWORD;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.fasterxml.jackson.databind.ObjectMapper;
import java.util.Map;
import java.util.UUID;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder;

// Own H2 database; a PostgreSQL run (TEST_DB_URL) uses that database instead, as every other API test does.
@SpringBootTest(
        properties =
                "spring.datasource.url=${TEST_DB_URL:jdbc:h2:mem:category_delete;MODE=PostgreSQL;DATABASE_TO_LOWER=TRUE;DEFAULT_NULL_ORDERING=HIGH;DB_CLOSE_DELAY=-1}")
@AutoConfigureMockMvc
@ActiveProfiles("test")
class AdminCategoryDeleteApiTest {

    private static final String ADMIN = "/api/v1/admin/";

    private static final String PASSWORD = "UserPass123!";

    @Autowired MockMvc mvc;
    @Autowired ObjectMapper json;
    private String adminToken;

    @BeforeEach
    void signInAdmin() throws Exception {
        adminToken = login(ADMIN_EMAIL, ADMIN_PASSWORD);
    }

    @Test
    void adminCanDeleteTool() throws Exception {
        String category = create("create", Map.of("name", "Delete fixture", "slug", slug("cat")));
        String sub =
                create(
                        "create",
                        Map.of("name", "Sub fixture", "slug", slug("sub"), "parentId", category));
        String tool =
                json.readTree(
                                mvc.perform(
                                                admin(post(ADMIN + "tools"))
                                                        .contentType(MediaType.APPLICATION_JSON)
                                                        .content(
                                                                json.writeValueAsString(
                                                                        Map.of(
                                                                                "name",
                                                                                "Delete fixture",
                                                                                "slug",
                                                                                slug("tool"),
                                                                                "subcategoryId",
                                                                                sub))))
                                        .andExpect(status().isCreated())
                                        .andReturn()
                                        .getResponse()
                                        .getContentAsByteArray())
                        .path("data")
                        .path("id")
                        .asText();
        // the subcategory still holds the tool, so it cannot go yet
        mvc.perform(
                        admin(post(ADMIN + "categories/delete"))
                                .contentType(MediaType.APPLICATION_JSON)
                                .content("{\"id\":\"" + sub + "\"}"))
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.data.errorCode").value("CATEGORY_NOT_EMPTY"));
        mvc.perform(admin(delete(ADMIN + "tools/{id}", tool)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.message").value("Tool deleted successfully"));
        mvc.perform(admin(delete(ADMIN + "tools/{id}", tool)))
                .andExpect(status().isNotFound())
                .andExpect(jsonPath("$.data.errorCode").value("RESOURCE_NOT_FOUND"));
        // children first, then the parent
        mvc.perform(
                        admin(post(ADMIN + "categories/delete"))
                                .contentType(MediaType.APPLICATION_JSON)
                                .content("{\"id\":\"" + category + "\"}"))
                .andExpect(status().isConflict());
        deleteCategory(sub);
        deleteCategory(category);
    }

    @Test
    void toolCannotBeCreatedWithoutASubcategory() throws Exception {
        String category = create("create", Map.of("name", "Top fixture", "slug", slug("cat")));
        mvc.perform(
                        admin(post(ADMIN + "tools"))
                                .contentType(MediaType.APPLICATION_JSON)
                                .content(
                                        json.writeValueAsString(
                                                Map.of("name", "No sub", "slug", slug("tool")))))
                .andExpect(status().isBadRequest());
        // a top-level category is not a subcategory
        mvc.perform(
                        admin(post(ADMIN + "tools"))
                                .contentType(MediaType.APPLICATION_JSON)
                                .content(
                                        json.writeValueAsString(
                                                Map.of(
                                                        "name",
                                                        "Top only",
                                                        "slug",
                                                        slug("tool"),
                                                        "subcategoryId",
                                                        category))))
                .andExpect(status().isUnprocessableEntity());
        deleteCategory(category);
    }

    @Test
    void adminCanDeleteEmptyCategory() throws Exception {
        String category = create("create", Map.of("name", "Delete fixture", "slug", slug("cat")));
        deleteCategory(category);
    }

    @Test
    void deletingUnknownIdReturnsNotFound() throws Exception {
        mvc.perform(
                        admin(post(ADMIN + "categories/delete"))
                                .contentType(MediaType.APPLICATION_JSON)
                                .content("{\"id\":\"" + UUID.randomUUID() + "\"}"))
                .andExpect(status().isNotFound())
                .andExpect(jsonPath("$.data.errorCode").value("RESOURCE_NOT_FOUND"));
        mvc.perform(admin(delete(ADMIN + "tools/{id}", UUID.randomUUID())))
                .andExpect(status().isNotFound())
                .andExpect(jsonPath("$.data.errorCode").value("RESOURCE_NOT_FOUND"));
    }

    @Test
    void deleteRequiresAdmin() throws Exception {
        String body = "{\"id\":\"" + UUID.randomUUID() + "\"}";
        mvc.perform(
                        post(ADMIN + "categories/delete")
                                .contentType(MediaType.APPLICATION_JSON)
                                .content(body))
                .andExpect(status().isUnauthorized());
        mvc.perform(
                        bearer(post(ADMIN + "categories/delete"), registerUser())
                                .contentType(MediaType.APPLICATION_JSON)
                                .content(body))
                .andExpect(status().isForbidden());
        mvc.perform(delete(ADMIN + "tools/{id}", UUID.randomUUID()))
                .andExpect(status().isUnauthorized());
        mvc.perform(bearer(delete(ADMIN + "tools/{id}", UUID.randomUUID()), registerUser()))
                .andExpect(status().isForbidden());
    }

    private static String slug(String prefix) {
        return prefix + "-" + UUID.randomUUID();
    }

    private String create(String action, Map<String, String> request) throws Exception {
        return json.readTree(
                        mvc.perform(
                                        admin(post(ADMIN + "categories/" + action))
                                                .contentType(MediaType.APPLICATION_JSON)
                                                .content(json.writeValueAsString(request)))
                                .andExpect(status().isCreated())
                                .andReturn()
                                .getResponse()
                                .getContentAsByteArray())
                .path("data")
                .path("id")
                .asText();
    }

    private void deleteCategory(String id) throws Exception {
        mvc.perform(
                        admin(post(ADMIN + "categories/delete"))
                                .contentType(MediaType.APPLICATION_JSON)
                                .content("{\"id\":\"" + id + "\"}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.success").value(true))
                .andExpect(jsonPath("$.message").value("Category deleted successfully"));
        mvc.perform(
                        admin(post(ADMIN + "categories/delete"))
                                .contentType(MediaType.APPLICATION_JSON)
                                .content("{\"id\":\"" + id + "\"}"))
                .andExpect(status().isNotFound());
    }

    private String registerUser() throws Exception {
        String email = UUID.randomUUID() + "@test.local";
        mvc.perform(
                        post("/api/v1/auth/register")
                                .contentType(MediaType.APPLICATION_JSON)
                                .content(
                                        json.writeValueAsString(
                                                Map.of(
                                                        "email",
                                                        email,
                                                        "fullName",
                                                        "Delete Test",
                                                        "password",
                                                        PASSWORD))))
                .andExpect(status().isCreated());
        return login(email, PASSWORD);
    }

    private String login(String email, String password) throws Exception {
        var response =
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
                        .andReturn()
                        .getResponse();
        return json.readTree(response.getContentAsByteArray())
                .path("data")
                .path("accessToken")
                .asText();
    }

    private MockHttpServletRequestBuilder admin(MockHttpServletRequestBuilder request) {
        return bearer(request, adminToken);
    }

    private MockHttpServletRequestBuilder bearer(
            MockHttpServletRequestBuilder request, String token) {
        return request.header(HttpHeaders.AUTHORIZATION, "Bearer " + token);
    }
}
