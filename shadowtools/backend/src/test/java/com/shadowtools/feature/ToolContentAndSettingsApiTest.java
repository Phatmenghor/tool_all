package com.shadowtools.feature;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.fasterxml.jackson.databind.JsonNode;
import com.shadowtools.features.masterdata.repository.ToolDefinitionRepository;
import com.shadowtools.support.AbstractApiTest;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.MediaType;

/** Tool guide content, public category lists and admin settings. */
class ToolContentAndSettingsApiTest extends AbstractApiTest {
    @Autowired ToolDefinitionRepository tools;

    private String toolId() {
        return tools.findBySlug("merge-pdf").get(0).getId().toString();
    }

    @Test
    void sectionsAndFaqsCanBeSavedReorderedAndDeleted() throws Exception {
        String id = toolId();
        String sectionKey = "k-" + uid();
        JsonNode section =
                body(mvc.perform(
                                        admin(put("/api/v1/admin/tools/" + id + "/sections"))
                                                .contentType(MediaType.APPLICATION_JSON)
                                                .content(json.writeValueAsString(Map.of(
                                                        "sectionKey", sectionKey, "titleEn", "T",
                                                        "bodyHtmlEn", "<p>x</p>", "sortOrder", 1, "visible", true))))
                                .andExpect(status().isOk())
                                .andReturn())
                        .path("data");
        JsonNode faq =
                body(mvc.perform(
                                        admin(put("/api/v1/admin/tools/" + id + "/faqs"))
                                                .contentType(MediaType.APPLICATION_JSON)
                                                .content(
                                                        "{\"questionEn\":\"Q?\",\"answerHtmlEn\":\"<p>A</p>\",\"sortOrder\":1,\"active\":true}"))
                                .andExpect(status().isOk())
                                .andReturn())
                        .path("data");

        mvc.perform(
                        admin(put("/api/v1/admin/tools/" + id + "/sections/reorder"))
                                .contentType(MediaType.APPLICATION_JSON)
                                .content(
                                        "{\"orderedIds\":[\""
                                                + section.path("id").asText()
                                                + "\"]}"))
                .andExpect(status().isOk());
        mvc.perform(
                        admin(put("/api/v1/admin/tools/" + id + "/faqs/reorder"))
                                .contentType(MediaType.APPLICATION_JSON)
                                .content("{\"orderedIds\":[\"" + faq.path("id").asText() + "\"]}"))
                .andExpect(status().isOk());
        mvc.perform(get("/api/v1/public/tools/merge-pdf/content")).andExpect(status().isOk());

        mvc.perform(
                        admin(
                                delete(
                                        "/api/v1/admin/tools/"
                                                + id
                                                + "/sections/"
                                                + section.path("id").asText())))
                .andExpect(status().isOk());
        JsonNode restored = body(mvc.perform(admin(put("/api/v1/admin/tools/" + id + "/sections"))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(json.writeValueAsString(Map.of("sectionKey", sectionKey, "titleEn", "Restored"))))
                .andExpect(status().isOk()).andReturn()).path("data");
        assertThat(restored.path("id").asText()).isEqualTo(section.path("id").asText());
        assertThat(jdbc.queryForObject("select deleted_at is null from tool_content_sections where id = ?",
                Boolean.class, java.util.UUID.fromString(section.path("id").asText()))).isTrue();
        mvc.perform(admin(delete("/api/v1/admin/tools/" + id + "/faqs/" + faq.path("id").asText())))
                .andExpect(status().isOk());
    }

    @Test
    void contentValidationAndAuthErrors() throws Exception {
        String id = toolId();
        mvc.perform(
                        admin(put("/api/v1/admin/tools/" + id + "/sections"))
                                .contentType(MediaType.APPLICATION_JSON)
                                .content("{\"titleEn\":\"no key\"}"))
                .andExpect(status().isBadRequest());
        mvc.perform(
                        admin(put("/api/v1/admin/tools/" + id + "/faqs/reorder"))
                                .contentType(MediaType.APPLICATION_JSON)
                                .content("{\"orderedIds\":[]}"))
                .andExpect(status().isBadRequest());
        mvc.perform(
                        put("/api/v1/admin/tools/" + id + "/faqs")
                                .contentType(MediaType.APPLICATION_JSON)
                                .content("{}"))
                .andExpect(status().isUnauthorized());
        mvc.perform(
                        bearer(put("/api/v1/admin/tools/" + id + "/faqs"), newUser().get("token"))
                                .contentType(MediaType.APPLICATION_JSON)
                                .content("{}"))
                .andExpect(status().isForbidden());
        mvc.perform(admin(delete("/api/v1/admin/tools/" + id + "/faqs/" + UUID.randomUUID())))
                .andExpect(status().isNotFound());
        mvc.perform(get("/api/v1/public/tools/unknown-tool/content"))
                .andExpect(status().isNotFound());
    }

    @Test
    void publicCategoryListsAndGroups() throws Exception {
        for (String path : List.of("/api/v1/public/tools/popular", "/api/v1/public/tools/recent")) {
            assertThat(
                            body(mvc.perform(get(path)).andExpect(status().isOk()).andReturn())
                                    .path("success")
                                    .asBoolean())
                    .isTrue();
        }
        JsonNode categories =
                body(mvc.perform(
                                        post("/api/v1/public/categories/list")
                                                .contentType(MediaType.APPLICATION_JSON)
                                                .content("{\"level\":0}"))
                                .andReturn())
                        .path("data");
        assertThat(categories).hasSize(6);
        String slug = categories.get(0).path("slug").asText();
        mvc.perform(get("/api/v1/public/categories/" + slug + "/groups"))
                .andExpect(status().isOk());
    }

    @Test
    void settingsCrudAndErrors() throws Exception {
        String key = "test." + uid();
        mvc.perform(
                        admin(post("/api/v1/admin/settings"))
                                .contentType(MediaType.APPLICATION_JSON)
                                .content("{\"key\":\"" + key + "\",\"value\":\"v\"}"))
                .andExpect(status().isCreated());
        mvc.perform(
                        admin(post("/api/v1/admin/settings"))
                                .contentType(MediaType.APPLICATION_JSON)
                                .content("{\"key\":\"" + key + "\",\"value\":\"v\"}"))
                .andExpect(status().isConflict());
        mvc.perform(
                        admin(post("/api/v1/admin/settings"))
                                .contentType(MediaType.APPLICATION_JSON)
                                .content("{\"key\":\"BAD KEY\"}"))
                .andExpect(status().isBadRequest());
        mvc.perform(
                        admin(post("/api/v1/admin/settings/all"))
                                .contentType(MediaType.APPLICATION_JSON)
                                .content("{}"))
                .andExpect(status().isOk());
        mvc.perform(
                        admin(put("/api/v1/admin/settings/" + key))
                                .contentType(MediaType.APPLICATION_JSON)
                                .content("{\"value\":\"w\"}"))
                .andExpect(status().isOk());
        mvc.perform(admin(delete("/api/v1/admin/settings/" + key))).andExpect(status().isOk());
        mvc.perform(admin(delete("/api/v1/admin/settings/" + key)))
                .andExpect(status().isNotFound());
        mvc.perform(
                        bearer(post("/api/v1/admin/settings/all"), newUser().get("token"))
                                .contentType(MediaType.APPLICATION_JSON)
                                .content("{}"))
                .andExpect(status().isForbidden());
    }
}
