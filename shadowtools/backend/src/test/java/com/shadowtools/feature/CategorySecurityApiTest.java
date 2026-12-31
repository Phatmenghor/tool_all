package com.shadowtools.feature;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.fasterxml.jackson.databind.JsonNode;
import com.shadowtools.support.AbstractApiTest;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;
import org.springframework.http.MediaType;

import java.util.Map;

/** Security review regressions for the category endpoints: authorization and public input limits. */
class CategorySecurityApiTest extends AbstractApiTest {

    private static final String[] ADMIN_PATHS = {
        "tree", "all", "get", "create", "update", "delete", "tools/move", "tools/link", "tools/unlink"
    };

    @Test
    void everyAdminCategoryEndpointRefusesAnonymousAndOrdinaryUsers() throws Exception {
        Map<String, String> user = newUser();
        String userToken = user.get("token");
        for (String path : ADMIN_PATHS) {
            String url = "/api/v1/admin/categories/" + path;
            mvc.perform(post(url).contentType(MediaType.APPLICATION_JSON).content("{}")).andExpect(status().isUnauthorized());
            mvc.perform(bearer(post(url).contentType(MediaType.APPLICATION_JSON).content("{}"), userToken))
                    .andExpect(status().isForbidden());
        }
    }

    @Test
    void adminCreateIgnoresServerOwnedFieldsSoNothingCanBeMassAssigned() throws Exception {
        String slug = "mass-" + uid().substring(0, 8);
        JsonNode created =
                body(
                        mvc.perform(
                                        admin(post("/api/v1/admin/categories/create"))
                                                .contentType(MediaType.APPLICATION_JSON)
                                                .content("{\"name\":\"Mass Assign\",\"slug\":\"" + slug + "\",\"level\":2,\"code\":\"hack\",\"isDeleted\":true,\"createdBy\":\"evil\",\"id\":\"00000000-0000-0000-0000-000000000001\",\"sortOrder\":-5}"))
                                .andExpect(status().isCreated())
                                .andReturn())
                        .path("data");
        try {
            assertThat(created.path("level").asInt()).isZero();
            assertThat(created.path("code").asText()).isEqualTo("cat_" + slug.replace('-', '_'));
            assertThat(created.path("id").asText()).isNotEqualTo("00000000-0000-0000-0000-000000000001");
            assertThat(jdbc.queryForObject("select sort_order from tool_categories where slug = ?", Integer.class, slug))
                    .isPositive();
            assertThat(created.path("createdBy").asText()).isNotEqualTo("evil");
        } finally {
            deleteFixture(created);
        }
    }

    @ParameterizedTest
    @ValueSource(strings = {"createdBy", "status", "definition", "zzz", "category.parent.createdBy", "description; DROP TABLE tools"})
    void publicToolSearchOnlyOrdersByDisplayColumns(String sortBy) throws Exception {
        String body = "{\"pageSize\":5,\"sortBy\":\"" + sortBy.replace("\"", "") + "\"}";
        JsonNode out =
                body(
                        mvc.perform(post("/api/v1/public/tools/all").contentType(MediaType.APPLICATION_JSON).content(body))
                                .andReturn());
        // never a server error: a bad field is either refused by validation or replaced by the default order
        assertThat(out.path("success").asBoolean() || out.path("data").path("errorCode").asText().equals("VALIDATION_ERROR")).isTrue();
    }

    @Test
    void publicTreeHidesNodesWithoutUsableTools() throws Exception {
        String slug = "hidden-" + uid().substring(0, 8);
        JsonNode created = body(mvc.perform(
                        admin(post("/api/v1/admin/categories/create"))
                                .contentType(MediaType.APPLICATION_JSON)
                                .content("{\"name\":\"Hidden Top\",\"slug\":\"" + slug + "\"}"))
                .andExpect(status().isCreated())
                .andReturn()).path("data");
        try {
            JsonNode tree = body(mvc.perform(post("/api/v1/public/categories/tree")).andReturn()).path("data");
            for (JsonNode c : tree) assertThat(c.path("slug").asText()).isNotEqualTo(slug);
            mvc.perform(post("/api/v1/public/categories/node").contentType(MediaType.APPLICATION_JSON)
                            .content("{\"path\":[\"" + slug + "\"]}"))
                    .andExpect(status().isNotFound());
        } finally {
            deleteFixture(created);
        }
    }
    private void deleteFixture(JsonNode node) throws Exception {
        mvc.perform(admin(post("/api/v1/admin/categories/delete"))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"id\":\"" + node.path("id").asText() + "\"}"))
                .andExpect(status().isOk());
    }
}
