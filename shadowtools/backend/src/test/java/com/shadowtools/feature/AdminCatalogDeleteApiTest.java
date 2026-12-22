package com.shadowtools.feature;

import static com.shadowtools.support.AbstractApiTest.ADMIN_EMAIL;
import static com.shadowtools.support.AbstractApiTest.ADMIN_PASSWORD;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.shadowtools.config.AppProperties;
import com.shadowtools.features.middleware.worker.component.WorkerClient;
import java.nio.file.Path;
import java.util.Map;
import java.util.UUID;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.io.TempDir;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.context.TestConfiguration;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Primary;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder;

@SpringBootTest(
        properties =
                "spring.datasource.url=jdbc:h2:mem:catalog_delete;MODE=PostgreSQL;DATABASE_TO_LOWER=TRUE;DEFAULT_NULL_ORDERING=HIGH;DB_CLOSE_DELAY=-1")
@AutoConfigureMockMvc
@ActiveProfiles("test")
class AdminCatalogDeleteApiTest {

    private static final String ADMIN = "/api/v1/admin/";

    private static final String PASSWORD = "UserPass123!";

    @TempDir static Path resultDirectory;
    @Autowired MockMvc mvc;
    @Autowired ObjectMapper json;
    private String adminToken;

    @DynamicPropertySource
    static void storage(DynamicPropertyRegistry registry) {
        registry.add("app.storage.dir", resultDirectory::toString);
    }

    @BeforeEach
    void signInAdmin() throws Exception {
        adminToken = login(ADMIN_EMAIL, ADMIN_PASSWORD);
    }

    @Test
    void adminCanDeleteTool() throws Exception {
        String category =
                create(
                        "categories",
                        Map.of(
                                "name",
                                "Delete fixture",
                                "slug",
                                "cat-" + UUID.randomUUID().toString()));
        try {
            String tool =
                    create(
                            "tools",
                            Map.of(
                                    "name",
                                    "Delete fixture",
                                    "slug",
                                    "tool-" + UUID.randomUUID().toString(),
                                    "categoryId",
                                    category));
            assertDeleted("tools", tool, "Tool deleted successfully");
        } finally {
            mvc.perform(admin(delete(ADMIN + "categories/{id}", category)));
        }
    }

    @Test
    void adminCanDeleteEmptyCategory() throws Exception {
        String category =
                create(
                        "categories",
                        Map.of(
                                "name",
                                "Delete fixture",
                                "slug",
                                "cat-" + UUID.randomUUID().toString()));
        assertDeleted("categories", category, "Category deleted successfully");
    }

    @ParameterizedTest
    @ValueSource(strings = {"tools", "categories"})
    void deletingUnknownIdReturnsNotFound(String resource) throws Exception {
        assertNotFound(resource, UUID.randomUUID().toString());
    }

    @ParameterizedTest
    @ValueSource(strings = {"tools", "categories"})
    void deleteRequiresAdmin(String resource) throws Exception {
        String endpoint = ADMIN + resource + "/{id}";
        UUID id = UUID.randomUUID();
        mvc.perform(delete(endpoint, id)).andExpect(status().isUnauthorized());
        mvc.perform(bearer(delete(endpoint, id), registerUser())).andExpect(status().isForbidden());
    }

    private String create(String resource, Map<String, String> request) throws Exception {
        return json.readTree(
                        mvc.perform(
                                        admin(post(ADMIN + resource))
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

    private void assertDeleted(String resource, String id, String message) throws Exception {
        mvc.perform(admin(delete(ADMIN + resource + "/{id}", id)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.success").value(true))
                .andExpect(jsonPath("$.message").value(message));
        assertNotFound(resource, id);
    }

    private void assertNotFound(String resource, String id) throws Exception {
        mvc.perform(admin(delete(ADMIN + resource + "/{id}", id)))
                .andExpect(status().isNotFound())
                .andExpect(jsonPath("$.data.errorCode").value("RESOURCE_NOT_FOUND"));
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

    @TestConfiguration(proxyBeanMethods = false)
    static class WorkerConfiguration {
        @Bean
        @Primary
        WorkerClient catalogWorker(AppProperties properties, ObjectMapper mapper) {
            return new WorkerClient(properties, mapper) {
                @Override
                public Map<String, Boolean> availableTools() {
                    return Map.of();
                }
            };
        }
    }

    private MockHttpServletRequestBuilder admin(MockHttpServletRequestBuilder request) {
        return bearer(request, adminToken);
    }

    private MockHttpServletRequestBuilder bearer(
            MockHttpServletRequestBuilder request, String token) {
        return request.header(HttpHeaders.AUTHORIZATION, "Bearer " + token);
    }
}
