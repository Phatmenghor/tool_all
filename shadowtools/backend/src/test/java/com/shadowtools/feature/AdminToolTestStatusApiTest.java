package com.shadowtools.feature;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.shadowtools.support.AbstractApiTest;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder;

/** The private test mark: admin only, and invisible to the public API. */
class AdminToolTestStatusApiTest extends AbstractApiTest {

    private static final String SEARCH = "{\"search\":\"Merge PDF\",\"pageNo\":1,\"pageSize\":50}";

    private static MockHttpServletRequestBuilder mark(String id, String body) {
        return put("/api/v1/admin/tools/" + id + "/test-status")
                .contentType(MediaType.APPLICATION_JSON)
                .content(body);
    }

    private String adminStatus() throws Exception {
        String json =
                mvc.perform(
                                admin(post("/api/v1/admin/tools/all"))
                                        .contentType(MediaType.APPLICATION_JSON)
                                        .content(SEARCH))
                        .andExpect(status().isOk())
                        .andReturn()
                        .getResponse()
                        .getContentAsString();
        return com.jayway.jsonpath.JsonPath.<java.util.List<String>>read(
                        json, "$.data.content[?(@.slug == 'merge-pdf')].testStatus")
                .get(0);
    }

    @Test
    void marksAndUnmarksIdempotently() throws Exception {
        String id = toolId("merge-pdf");
        assertThat(adminStatus()).isEqualTo("PENDING");
        try {
            for (String value : new String[] {"SUCCESS", "SUCCESS", "PENDING", "PENDING", "SUCCESS"}) {
                mvc.perform(admin(mark(id, "{\"status\":\"" + value + "\"}")))
                        .andExpect(status().isOk())
                        .andExpect(jsonPath("$.data.id").value(id))
                        .andExpect(jsonPath("$.data.testStatus").value(value));
                assertThat(adminStatus()).isEqualTo(value);
            }
            for (String url :
                    new String[] {"/api/v1/public/tools/merge-pdf", "/api/v1/public/tools/popular"}) {
                String body =
                        mvc.perform(get(url))
                                .andExpect(status().isOk())
                                .andReturn()
                                .getResponse()
                                .getContentAsString();
                assertThat(body).doesNotContain("testStatus");
            }
            String list =
                    mvc.perform(
                                    post("/api/v1/public/tools/all")
                                            .contentType(MediaType.APPLICATION_JSON)
                                            .content(SEARCH))
                            .andExpect(status().isOk())
                            .andReturn()
                            .getResponse()
                            .getContentAsString();
            assertThat(list).contains("merge-pdf").doesNotContain("testStatus");
        } finally {
            mvc.perform(admin(mark(id, "{\"status\":\"PENDING\"}")));
        }
    }

    @Test
    void rejectsBadInputUnknownToolsAndNonAdmins() throws Exception {
        String id = toolId("merge-pdf");
        for (String body : new String[] {"{}", "{\"status\":\"DONE\"}", "{\"status\":null}"}) {
            mvc.perform(admin(mark(id, body))).andExpect(status().isBadRequest());
        }
        String ok = "{\"status\":\"SUCCESS\"}";
        mvc.perform(admin(mark(UUID.randomUUID().toString(), ok))).andExpect(status().isNotFound());
        mvc.perform(mark(id, ok)).andExpect(status().isUnauthorized());
        mvc.perform(bearer(mark(id, ok), newUser().get("token"))).andExpect(status().isForbidden());
        assertThat(adminStatus()).isEqualTo("PENDING");
    }
}
