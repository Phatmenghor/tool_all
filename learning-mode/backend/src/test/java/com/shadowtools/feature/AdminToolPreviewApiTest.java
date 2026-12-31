package com.shadowtools.feature;

import java.util.Map;
import java.util.List;
import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.shadowtools.features.catalog.masterdata.repository.ToolDefinitionRepository;
import com.shadowtools.support.AbstractApiTest;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.MediaType;

/**
 * Admin preview & live test must reach tools that are NOT public, without ever loosening the public
 * endpoints.
 */
class AdminToolPreviewApiTest extends AbstractApiTest {

    @Autowired ToolDefinitionRepository toolRepository;

    private void setStatus(String slug, String status) throws Exception {
        mvc.perform(
                        admin(put("/api/v1/admin/tools/" + toolId(slug)))
                                .contentType(MediaType.APPLICATION_JSON)
                                .content("{\"status\":\"" + status + "\"}"))
                .andExpect(status().isOk());
    }

    @Test
    void previewEndpointRequiresAnAdmin() throws Exception {
        mvc.perform(get("/api/v1/admin/tools/preview/merge-pdf"))
                .andExpect(status().isUnauthorized());
        mvc.perform(bearer(get("/api/v1/admin/tools/preview/merge-pdf"), newUser().get("token")))
                .andExpect(status().isForbidden());
        mvc.perform(admin(get("/api/v1/admin/tools/preview/does-not-exist")))
                .andExpect(status().isNotFound());
    }

    @Test
    void plannedToolIsPreviewableByAdminButStillHiddenAndRejectedPublicly() throws Exception {
        setStatus("powerpoint-to-images", "PLANNED");
        try {
            mvc.perform(admin(get("/api/v1/admin/tools/preview/powerpoint-to-images")))
                    .andExpect(status().isOk())
                    .andExpect(jsonPath("$.data.detail.tool.slug").value("powerpoint-to-images"))
                    .andExpect(jsonPath("$.data.detail.tool.status").value("PLANNED"))
                    .andExpect(jsonPath("$.data.detail.tool.usable").value(false))
                    .andExpect(jsonPath("$.data.publiclyVisible").value(false))
                    .andExpect(jsonPath("$.data.engineAvailable").value(true))
                    .andExpect(jsonPath("$.data.effectiveEngineCode").value("powerpoint-to-images"))
                    .andExpect(jsonPath("$.data.content").exists());

            // the public surface is untouched
            mvc.perform(get("/api/v1/public/tools/powerpoint-to-images"))
                    .andExpect(status().isNotFound());
        } finally {
            setStatus("powerpoint-to-images", "READY");
        }
    }

    @Test
    void translationsDefinitionAndHiddenSectionsWorkOnAPlannedTool()
            throws Exception {
        // a throwaway planned tool, copied from a real one (the admin API does not create tools)
        String slug = "preview-test-" + uid();
        String id = java.util.UUID.randomUUID().toString();
        List<String> columns = jdbc.queryForList(
                "select column_name from information_schema.columns where lower(table_name) = 'tool_definitions' and lower(table_schema) = lower(current_schema())",
                String.class);
        Map<String, String> replaced = Map.of(
                "id", "cast(? as uuid)",
                "code", "cast(? as varchar)",
                "slug", "cast(? as varchar)",
                "name", "'Preview Test'",
                "status", "'PLANNED'");
        List<String> values = new java.util.ArrayList<>();
        List<String> args = new java.util.ArrayList<>();
        for (String column : columns) {
            String key = column.toLowerCase(java.util.Locale.ROOT);
            values.add(replaced.getOrDefault(key, key));
            if (key.equals("id")) args.add(id);
            if (key.equals("code")) args.add("custom_" + slug.replace('-', '_'));
            if (key.equals("slug")) args.add(slug);
        }
        jdbc.update(
                "insert into tool_definitions (" + String.join(", ", columns) + ") select "
                        + String.join(", ", values) + " from tool_definitions where slug = 'merge-pdf'",
                args.toArray());
        try {
            String tr =
                    "{\"en\":{\"name\":\"Preview Test"
                            + " 2\",\"shortDescription\":\"Clean\",\"seoTitle\":\"Preview SEO"
                            + " EN\",\"seoDescription\":\"SEO Desc"
                            + " EN\"},\"kh\":{\"name\":\"សាកល្បង\",\"shortDescription\":\"ខ្លី"
                            + " KH\",\"seoTitle\":\"ចំណងជើង SEO\",\"seoDescription\":\"ការពិពណ៌នា"
                            + " SEO\"}}";
            mvc.perform(
                            admin(put("/api/v1/admin/tools/" + id + "/translations"))
                                    .contentType(MediaType.APPLICATION_JSON)
                                    .content(tr))
                    .andExpect(status().isOk())
                    .andExpect(jsonPath("$.data.kh.name").value("សាកល្បង"))
                    .andExpect(jsonPath("$.data.kh.shortDescription").value("ខ្លី KH"))
                    .andExpect(jsonPath("$.data.en.seoTitle").value("Preview SEO EN"))
                    .andExpect(jsonPath("$.data.kh.seoTitle").value("ចំណងជើង SEO"))
                    .andExpect(jsonPath("$.data.en.name").value("Preview Test 2"));
            mvc.perform(
                            bearer(
                                    put("/api/v1/admin/tools/" + id + "/translations")
                                            .contentType(MediaType.APPLICATION_JSON)
                                            .content(tr),
                                    newUser().get("token")))
                    .andExpect(status().isForbidden());
            mvc.perform(
                            admin(get("/api/v1/admin/tools/preview/" + slug))
                                    .header("Accept-Language", "en"))
                    .andExpect(jsonPath("$.data.detail.seoTitle").value("Preview SEO EN"))
                    .andExpect(jsonPath("$.data.detail.seoDescription").value("SEO Desc EN"));
            mvc.perform(
                            admin(get("/api/v1/admin/tools/preview/" + slug))
                                    .header("Accept-Language", "kh"))
                    .andExpect(jsonPath("$.data.detail.tool.name").value("សាកល្បង"))
                    .andExpect(jsonPath("$.data.detail.tool.shortDescription").value("ខ្លី KH"))
                    .andExpect(jsonPath("$.data.detail.seoTitle").value("ចំណងជើង SEO"))
                    .andExpect(jsonPath("$.data.detail.seoDescription").value("ការពិពណ៌នា SEO"));

            // a hidden section shows in the admin preview but never in the public content API
            String section =
                    "{\"sectionKey\":\"hidden_x\",\"sectionType\":\"HTML\",\"titleEn\":\"Hidden\",\"bodyHtmlEn\":\"<p"
                        + " class=\\\"rt-callout\\\">x</p>\",\"sortOrder\":9,\"visible\":false}";
            mvc.perform(
                            admin(put("/api/v1/admin/tools/" + id + "/sections"))
                                    .contentType(MediaType.APPLICATION_JSON)
                                    .content(section))
                    .andExpect(status().isOk());
            String adminContent =
                    mvc.perform(admin(get("/api/v1/admin/tools/preview/" + slug)))
                            .andReturn()
                            .getResponse()
                            .getContentAsString();
            assertThat(adminContent).contains("hidden_x");
            mvc.perform(get("/api/v1/public/tools/" + slug + "/content"))
                    .andExpect(status().isNotFound()); // not public at all
        } finally {
            mvc.perform(admin(delete("/api/v1/admin/tools/" + id)));
        }
    }
}
