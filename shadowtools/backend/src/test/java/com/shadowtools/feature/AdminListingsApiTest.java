package com.shadowtools.feature;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.shadowtools.support.AbstractApiTest;
import org.junit.jupiter.api.Test;
import org.springframework.http.MediaType;

/** Admin listing endpoints that need no fixtures. */
class AdminListingsApiTest extends AbstractApiTest {

    @Test
    void feedbackUnreadCountIsANumberForAdminsOnly() throws Exception {
        assertThat(
                        body(mvc.perform(admin(get("/api/v1/admin/feedback/unread-count")))
                                        .andExpect(status().isOk())
                                        .andReturn())
                                .path("data")
                                .isNumber())
                .isTrue();
        mvc.perform(get("/api/v1/admin/feedback/unread-count"))
                .andExpect(status().isUnauthorized());
        mvc.perform(bearer(get("/api/v1/admin/feedback/unread-count"), newUser().get("token")))
                .andExpect(status().isForbidden());
    }

    @Test
    void categoriesSearchIsAdminOnly() throws Exception {
        mvc.perform(
                        admin(post("/api/v1/admin/categories/all"))
                                .contentType(MediaType.APPLICATION_JSON)
                                .content("{}"))
                .andExpect(status().isOk());
        mvc.perform(
                        bearer(post("/api/v1/admin/categories/all"), newUser().get("token"))
                                .contentType(MediaType.APPLICATION_JSON)
                                .content("{}"))
                .andExpect(status().isForbidden());
    }
}
