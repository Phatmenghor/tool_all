package com.shadowtools.feature;

import com.shadowtools.features.catalog.repository.ToolDefinitionRepository;
import com.shadowtools.support.AbstractApiTest;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.MediaType;
import org.springframework.mock.web.MockMultipartFile;
import org.springframework.test.web.servlet.request.MockMultipartHttpServletRequestBuilder;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

/** Admin preview & live test must reach tools that are NOT public, without ever loosening the public endpoints. */
class AdminToolPreviewApiTest extends AbstractApiTest {

    @Autowired ToolDefinitionRepository toolRepository;

    private MockMultipartHttpServletRequestBuilder previewJob(String tool, MockMultipartFile... files) {
        MockMultipartHttpServletRequestBuilder b = multipart("/api/v1/admin/tools/preview/jobs");
        b.param("tool", tool);
        b.param("options", "{}");
        for (MockMultipartFile f : files) b.file(f);
        return b;
    }

    private void setStatus(String slug, String status) throws Exception {
        mvc.perform(admin(put("/api/v1/admin/tools/" + toolId(slug))).contentType(MediaType.APPLICATION_JSON)
                .content("{\"status\":\"" + status + "\"}")).andExpect(status().isOk());
    }

    @Test
    void previewEndpointRequiresAnAdmin() throws Exception {
        mvc.perform(get("/api/v1/admin/tools/preview/merge-pdf")).andExpect(status().isUnauthorized());
        mvc.perform(bearer(get("/api/v1/admin/tools/preview/merge-pdf"), newUser().get("token"))).andExpect(status().isForbidden());
        mvc.perform(multipart("/api/v1/admin/tools/preview/jobs").param("tool", "merge-pdf")).andExpect(status().isUnauthorized());
        mvc.perform(admin(get("/api/v1/admin/tools/preview/does-not-exist"))).andExpect(status().isNotFound());
    }

    @Test
    void plannedToolIsPreviewableByAdminButStillHiddenAndRejectedPublicly() throws Exception {
        setStatus("merge-pdf", "PLANNED");
        try {
            mvc.perform(admin(get("/api/v1/admin/tools/preview/merge-pdf"))).andExpect(status().isOk())
                    .andExpect(jsonPath("$.data.detail.tool.slug").value("merge-pdf"))
                    .andExpect(jsonPath("$.data.detail.tool.status").value("PLANNED"))
                    .andExpect(jsonPath("$.data.detail.tool.usable").value(false))
                    .andExpect(jsonPath("$.data.publiclyVisible").value(false))
                    .andExpect(jsonPath("$.data.engineAvailable").value(true))
                    .andExpect(jsonPath("$.data.effectiveEngineCode").value("merge-pdf"))
                    .andExpect(jsonPath("$.data.content").exists());

            // the public surface is untouched
            mvc.perform(get("/api/v1/public/tools/merge-pdf")).andExpect(status().isNotFound());
            mvc.perform(job("merge-pdf", "{}", "10.9.9.9", pdf("a.pdf"), pdf("b.pdf"))).andExpect(status().is4xxClientError());

            long before = toolRepository.findBySlug("merge-pdf").get(0).getUseCount();
            mvc.perform(admin(previewJob("merge-pdf", pdf("a.pdf"), pdf("b.pdf")))).andExpect(status().isCreated())
                    .andExpect(jsonPath("$.data.status").value("COMPLETED"))
                    .andExpect(jsonPath("$.data.downloadUrl").exists());
            assertThat(toolRepository.findBySlug("merge-pdf").get(0).getUseCount()).isEqualTo(before);   // admin test runs are not public usage
        } finally {
            setStatus("merge-pdf", "READY");
        }
    }

    @Test
    void previewJobReportsToolUnavailableWhenTheEngineIsMissingOnTheWorker() throws Exception {
        // the stub worker reports word-to-pdf as not available
        mvc.perform(admin(get("/api/v1/admin/tools/preview/word-to-pdf"))).andExpect(status().isOk())
                .andExpect(jsonPath("$.data.engineAvailable").value(false))
                .andExpect(jsonPath("$.data.publiclyVisible").value(false));
        mvc.perform(admin(previewJob("word-to-pdf", new MockMultipartFile("files", "a.docx", "application/octet-stream", "x".getBytes()))))
                .andExpect(status().isServiceUnavailable())
                .andExpect(jsonPath("$.data.errorCode").value("TOOL_UNAVAILABLE"));
        int publicStatus = mvc.perform(job("word-to-pdf", "{}", "10.9.9.8", pdf("a.pdf"))).andReturn().getResponse().getStatus();
        assertThat(publicStatus).isIn(404, 409, 503);   // the public endpoint never runs it
    }

    @Test
    void newToolGetsStarterContentAndTranslationsDefinitionAndHiddenSectionsWork() throws Exception {
        String catId = body(mvc.perform(admin(get("/api/v1/admin/categories"))).andReturn()).path("data").get(0).path("id").asText();
        String slug = "preview-test-" + uid();
        String created = mvc.perform(admin(post("/api/v1/admin/tools")).contentType(MediaType.APPLICATION_JSON)
                .content("{\"categoryId\":\"" + catId + "\",\"name\":\"Preview Test\",\"slug\":\"" + slug + "\",\"shortDescription\":\"A test tool\"}"))
                .andExpect(status().isCreated()).andReturn().getResponse().getContentAsString();
        String id = json.readTree(created).path("data").path("id").asText();
        try {
            // starter sections were seeded for the new tool
            mvc.perform(admin(get("/api/v1/admin/tools/preview/" + slug))).andExpect(status().isOk())
                    .andExpect(jsonPath("$.data.content.sections[0].sectionKey").value("how_to_use"))
                    .andExpect(jsonPath("$.data.content.sections.length()").value(4))
                    .andExpect(jsonPath("$.data.translations.en.name").value("Preview Test"));

            String tr = "{\"en\":{\"name\":\"Preview Test 2\",\"shortDescription\":\"Clean\",\"description\":\"Long\",\"limitations\":\"EN lim\",\"seoTitle\":\"Spaces\"},\"kh\":{\"name\":\"សាកល្បង\",\"limitations\":\"KH lim\"}}";
            mvc.perform(admin(put("/api/v1/admin/tools/" + id + "/translations")).contentType(MediaType.APPLICATION_JSON).content(tr))
                    .andExpect(status().isOk()).andExpect(jsonPath("$.data.kh.name").value("សាកល្បង"))
                    .andExpect(jsonPath("$.data.kh.limitations").value("KH lim"))
                    .andExpect(jsonPath("$.data.en.seoTitle").value("Spaces"));
            mvc.perform(bearer(put("/api/v1/admin/tools/" + id + "/translations").contentType(MediaType.APPLICATION_JSON).content(tr), newUser().get("token")))
                    .andExpect(status().isForbidden());
            mvc.perform(admin(get("/api/v1/admin/tools/preview/" + slug)).header("Accept-Language", "kh"))
                    .andExpect(jsonPath("$.data.detail.tool.name").value("សាកល្បង"))
                    .andExpect(jsonPath("$.data.detail.limitations").value("KH lim"));

            mvc.perform(admin(put("/api/v1/admin/tools/" + id)).contentType(MediaType.APPLICATION_JSON)
                    .content("{\"strategy\":\"CLIENT_SIDE\",\"engineCode\":\"json-formatter\",\"versionLabel\":\"2.0.0\",\"published\":false,\"enabled\":true}"))
                    .andExpect(status().isOk())
                    .andExpect(jsonPath("$.data.strategy").value("CLIENT_SIDE"))
                    .andExpect(jsonPath("$.data.engineCode").value("json-formatter"));

            // a hidden section shows in the admin preview but never in the public content API
            String section = "{\"sectionKey\":\"hidden_x\",\"sectionType\":\"HTML\",\"titleEn\":\"Hidden\",\"bodyHtmlEn\":\"<p class=\\\"rt-callout\\\">x</p>\",\"sortOrder\":9,\"visible\":false}";
            mvc.perform(admin(put("/api/v1/admin/tools/" + id + "/sections")).contentType(MediaType.APPLICATION_JSON).content(section)).andExpect(status().isOk());
            String adminContent = mvc.perform(admin(get("/api/v1/admin/tools/preview/" + slug))).andReturn().getResponse().getContentAsString();
            assertThat(adminContent).contains("hidden_x");
            mvc.perform(get("/api/v1/public/tools/" + slug + "/content")).andExpect(status().isNotFound());   // not public at all

            String def = "{\"definition\":{\"files\":null,\"options\":[{\"name\":\"input\",\"label\":\"Text\",\"labelKh\":\"អត្ថបទ\",\"type\":\"textarea\"}],\"output\":\"text\"}}";
            mvc.perform(admin(put("/api/v1/admin/tools/" + id + "/definition")).contentType(MediaType.APPLICATION_JSON).content(def)).andExpect(status().isOk());
            mvc.perform(admin(put("/api/v1/admin/tools/" + id + "/definition")).contentType(MediaType.APPLICATION_JSON).content("{\"definition\":\"nope\"}")).andExpect(status().isBadRequest());
            mvc.perform(admin(get("/api/v1/admin/tools/preview/" + slug))).andExpect(status().isOk())
                    .andExpect(jsonPath("$.data.detail.definition.options[0].labelKh").value("អត្ថបទ"));
        } finally {
            mvc.perform(admin(delete("/api/v1/admin/tools/" + id)));
        }
    }

    @Test
    void fullCreateToolSavesTranslationsDefinitionSectionsAndFaqsInOneCall() throws Exception {
        String catId = body(mvc.perform(admin(get("/api/v1/admin/categories"))).andReturn()).path("data").get(0).path("id").asText();
        String slug = "full-create-" + uid();
        String payload = """
                {
                  "categoryId": "%s",
                  "name": "Full Tool",
                  "slug": "%s",
                  "shortDescription": "Short EN",
                  "strategy": "CLIENT_SIDE",
                  "engineCode": "json-formatter",
                  "versionLabel": "1.2.0",
                  "published": false,
                  "enabled": true,
                  "active": true,
                  "translations": {
                    "en": {"name": "Full Tool", "shortDescription": "Short EN", "description": "Long EN", "limitations": "Limit EN", "seoTitle": "SEO EN"},
                    "kh": {"name": "ឧបករណ៍ពេញ", "shortDescription": "ខ្លី KH", "limitations": "ដែនកំណត់ KH"}
                  },
                  "definition": {
                    "files": {"label": "Files", "labelKh": "ឯកសារ", "accept": [".pdf"], "min": 1, "max": 5},
                    "options": [{"name": "mode", "label": "Mode", "labelKh": "របៀប", "type": "select", "options": [{"value": "a", "label": "A", "labelKh": "ក"}]}],
                    "output": "pdf"
                  },
                  "sections": [
                    {"sectionKey": "how_to_use", "sectionType": "STEPS", "titleEn": "How to use", "titleKh": "របៀបប្រើ", "bodyHtmlEn": "<ol><li>Step 1</li></ol>", "bodyHtmlKh": "<ol><li>ជំហាន ១</li></ol>", "sortOrder": 1, "visible": true}
                  ],
                  "faqs": [
                    {"questionEn": "Q1?", "questionKh": "ស១?", "answerHtmlEn": "<p>A1</p>", "answerHtmlKh": "<p>ច១</p>", "sortOrder": 1, "active": true}
                  ]
                }
                """.formatted(catId, slug);
        String created = mvc.perform(admin(post("/api/v1/admin/tools")).contentType(MediaType.APPLICATION_JSON).content(payload))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.data.slug").value(slug))
                .andExpect(jsonPath("$.data.strategy").value("CLIENT_SIDE"))
                .andReturn().getResponse().getContentAsString();
        String id = json.readTree(created).path("data").path("id").asText();
        try {
            mvc.perform(admin(get("/api/v1/admin/tools/preview/" + slug)).header("Accept-Language", "kh"))
                    .andExpect(status().isOk())
                    .andExpect(jsonPath("$.data.detail.version").value("1.2.0"))
                    .andExpect(jsonPath("$.data.detail.limitations").value("ដែនកំណត់ KH"))
                    .andExpect(jsonPath("$.data.detail.definition.files.labelKh").value("ឯកសារ"))
                    .andExpect(jsonPath("$.data.translations.en.description").value("Long EN"))
                    .andExpect(jsonPath("$.data.translations.kh.limitations").value("ដែនកំណត់ KH"))
                    .andExpect(jsonPath("$.data.content.sections[0].sectionKey").value("how_to_use"))
                    .andExpect(jsonPath("$.data.content.faqs[0].questionKh").value("ស១?"));
        } finally {
            mvc.perform(admin(delete("/api/v1/admin/tools/" + id)));
        }
    }
}
