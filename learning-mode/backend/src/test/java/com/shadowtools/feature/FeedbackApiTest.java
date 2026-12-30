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

class FeedbackApiTest extends AbstractApiTest {

    private static final String FORM =
            "{\"toolSlug\":\"merge-pdf\",\"rating\":4,\"message\":\"Please add page reordering by"
                    + " drag\",\"contactEmail\":\"visitor@example.com\"}";

    private String submit(String body) throws Exception {
        return body(mvc.perform(
                                post("/api/v1/public/feedback")
                                        .contentType(MediaType.APPLICATION_JSON)
                                        .content(body))
                        .andExpect(status().isCreated())
                        .andReturn())
                .path("data")
                .path("id")
                .asText();
    }

    @Test
    void visitorSubmitsAndStaffReviews() throws Exception {
        String id = submit(FORM);

        JsonNode list =
                body(mvc.perform(
                                        admin(post("/api/v1/admin/feedback/all"))
                                                .contentType(MediaType.APPLICATION_JSON)
                                                .content(
                                                        "{\"status\":\"PENDING\",\"toolSlug\":\"merge-pdf\",\"read\":false}"))
                                .andExpect(status().isOk())
                                .andReturn())
                        .path("data");
        assertThat(list.path("content").toString()).contains(id);

        JsonNode stats =
                body(mvc.perform(admin(get("/api/v1/admin/feedback/stats")))
                                .andExpect(status().isOk())
                                .andReturn())
                        .path("data");
        assertThat(stats.path("unread").asLong()).isGreaterThanOrEqualTo(1);
        assertThat(stats.path("daily30d")).hasSize(30);
        assertThat(stats.path("daily30d").get(29).path("count").asLong()).isGreaterThanOrEqualTo(1);
        assertThat(stats.path("ratingDistribution").path("4").asLong()).isGreaterThanOrEqualTo(1);

        // Opening it marks it read.
        JsonNode one =
                body(mvc.perform(admin(get("/api/v1/admin/feedback/" + id)))
                                .andExpect(status().isOk())
                                .andReturn())
                        .path("data");
        assertThat(one.path("isRead").asBoolean()).isTrue();
        assertThat(one.path("toolName").asText()).isNotBlank();

        JsonNode done =
                body(mvc.perform(
                                        admin(put("/api/v1/admin/feedback/" + id))
                                                .contentType(MediaType.APPLICATION_JSON)
                                                .content(
                                                        "{\"status\":\"DONE\",\"adminNote\":\"Shipped"
                                                            + " in v2\"}"))
                                .andExpect(status().isOk())
                                .andReturn())
                        .path("data");
        assertThat(done.path("status").asText()).isEqualTo("DONE");
        assertThat(done.path("resolvedAt").isNull()).isFalse();

        mvc.perform(
                        admin(put("/api/v1/admin/feedback/" + id))
                                .contentType(MediaType.APPLICATION_JSON)
                                .content("{\"status\":\"DONE\",\"adminNote\":\"Shipped in v2\"}"))
                .andExpect(status().isOk()); // no change: no new step
        mvc.perform(
                        admin(put("/api/v1/admin/feedback/" + id))
                                .contentType(MediaType.APPLICATION_JSON)
                                .content("{\"status\":\"APPROVED\",\"adminNote\":\"Reopened\"}"))
                .andExpect(status().isOk());
        JsonNode history =
                body(mvc.perform(admin(get("/api/v1/admin/feedback/" + id + "/history")))
                                .andExpect(status().isOk())
                                .andReturn())
                        .path("data");
        assertThat(history).hasSize(3);
        assertThat(history.get(0).path("fromStatus").asText()).isEqualTo("DONE");
        assertThat(history.get(0).path("toStatus").asText()).isEqualTo("APPROVED");
        assertThat(history.get(0).path("note").asText()).isEqualTo("Reopened");
        assertThat(history.get(1).path("toStatus").asText()).isEqualTo("DONE");
        assertThat(history.get(2).path("fromStatus").isNull()).isTrue();
        assertThat(history.get(2).path("actor").asText()).isEqualTo("visitor");

        mvc.perform(admin(delete("/api/v1/admin/feedback/" + id))).andExpect(status().isOk());
        mvc.perform(admin(get("/api/v1/admin/feedback/" + id))).andExpect(status().isNotFound());

        JsonNode dash =
                body(mvc.perform(admin(get("/api/v1/admin/dashboard")))
                                .andExpect(status().isOk())
                                .andReturn())
                        .path("data");
        assertThat(dash.path("toolsByStatus").isObject()).isTrue();
        assertThat(dash.path("signupsDaily30d")).hasSize(30);
        assertThat(dash.path("feedback").has("pending")).isTrue();
    }

    @Test
    void publicFormIsValidatedAndProtected() throws Exception {
        mvc.perform(
                        post("/api/v1/public/feedback")
                                .contentType(MediaType.APPLICATION_JSON)
                                .content("{\"toolSlug\":\"merge-pdf\",\"message\":\"x\"}"))
                .andExpect(status().isBadRequest());
        mvc.perform(
                        post("/api/v1/public/feedback")
                                .contentType(MediaType.APPLICATION_JSON)
                                .content(
                                        "{\"toolSlug\":\"merge-pdf\",\"rating\":9,\"message\":\"Broken"
                                            + " on big files\"}"))
                .andExpect(status().isBadRequest());
        mvc.perform(
                        post("/api/v1/public/feedback")
                                .contentType(MediaType.APPLICATION_JSON)
                                .content(
                                        "{\"toolSlug\":\"no-such-tool\",\"message\":\"Broken on big"
                                                + " files\"}"))
                .andExpect(status().isNotFound());

        long before =
                body(mvc.perform(admin(get("/api/v1/admin/feedback/stats"))).andReturn())
                        .path("data")
                        .path("total")
                        .asLong();
        submit(
                "{\"toolSlug\":\"merge-pdf\",\"message\":\"Buy cheap stuff"
                        + " here\",\"website\":\"http://spam\"}");
        long after =
                body(mvc.perform(admin(get("/api/v1/admin/feedback/stats"))).andReturn())
                        .path("data")
                        .path("total")
                        .asLong();
        assertThat(after).isEqualTo(before);

        mvc.perform(
                        post("/api/v1/admin/feedback/all")
                                .contentType(MediaType.APPLICATION_JSON)
                                .content("{}"))
                .andExpect(status().isUnauthorized());
        var user = newUser();
        mvc.perform(bearer(get("/api/v1/admin/feedback/stats"), user.get("token")))
                .andExpect(status().isForbidden());
    }
}
