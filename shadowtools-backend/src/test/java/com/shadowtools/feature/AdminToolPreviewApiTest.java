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

            String tr = "{\"en\":{\"name\":\"Preview Test 2\",\"shortDescription\":\"Clean\",\"seoTitle\":\"Preview SEO EN\",\"seoDescription\":\"SEO Desc EN\"},\"kh\":{\"name\":\"សាកល្បង\",\"shortDescription\":\"ខ្លី KH\",\"seoTitle\":\"ចំណងជើង SEO\",\"seoDescription\":\"ការពិពណ៌នា SEO\"}}";
            mvc.perform(admin(put("/api/v1/admin/tools/" + id + "/translations")).contentType(MediaType.APPLICATION_JSON).content(tr))
                    .andExpect(status().isOk()).andExpect(jsonPath("$.data.kh.name").value("សាកល្បង"))
                    .andExpect(jsonPath("$.data.kh.shortDescription").value("ខ្លី KH"))
                    .andExpect(jsonPath("$.data.en.seoTitle").value("Preview SEO EN"))
                    .andExpect(jsonPath("$.data.kh.seoTitle").value("ចំណងជើង SEO"))
                    .andExpect(jsonPath("$.data.en.name").value("Preview Test 2"));
            mvc.perform(bearer(put("/api/v1/admin/tools/" + id + "/translations").contentType(MediaType.APPLICATION_JSON).content(tr), newUser().get("token")))
                    .andExpect(status().isForbidden());
            mvc.perform(admin(get("/api/v1/admin/tools/preview/" + slug)).header("Accept-Language", "en"))
                    .andExpect(jsonPath("$.data.detail.seoTitle").value("Preview SEO EN"))
                    .andExpect(jsonPath("$.data.detail.seoDescription").value("SEO Desc EN"));
            mvc.perform(admin(get("/api/v1/admin/tools/preview/" + slug)).header("Accept-Language", "kh"))
                    .andExpect(jsonPath("$.data.detail.tool.name").value("សាកល្បង"))
                    .andExpect(jsonPath("$.data.detail.tool.shortDescription").value("ខ្លី KH"))
                    .andExpect(jsonPath("$.data.detail.seoTitle").value("ចំណងជើង SEO"))
                    .andExpect(jsonPath("$.data.detail.seoDescription").value("ការពិពណ៌នា SEO"));

            // a hidden section shows in the admin preview but never in the public content API
            String section = "{\"sectionKey\":\"hidden_x\",\"sectionType\":\"HTML\",\"titleEn\":\"Hidden\",\"bodyHtmlEn\":\"<p class=\\\"rt-callout\\\">x</p>\",\"sortOrder\":9,\"visible\":false}";
            mvc.perform(admin(put("/api/v1/admin/tools/" + id + "/sections")).contentType(MediaType.APPLICATION_JSON).content(section)).andExpect(status().isOk());
            String adminContent = mvc.perform(admin(get("/api/v1/admin/tools/preview/" + slug))).andReturn().getResponse().getContentAsString();
            assertThat(adminContent).contains("hidden_x");
            mvc.perform(get("/api/v1/public/tools/" + slug + "/content")).andExpect(status().isNotFound());   // not public at all
        } finally {
            mvc.perform(admin(delete("/api/v1/admin/tools/" + id)));
        }
    }

    @Test
    void fullUpdateReplacesTranslationsSectionsAndFaqsAtomically() throws Exception {
        String catId = body(mvc.perform(admin(get("/api/v1/admin/categories"))).andReturn()).path("data").get(0).path("id").asText();
        String slug = "full-update-" + uid();
        String created = mvc.perform(admin(post("/api/v1/admin/tools")).contentType(MediaType.APPLICATION_JSON)
                .content("{\"categoryId\":\"" + catId + "\",\"name\":\"Full Update\",\"slug\":\"" + slug + "\",\"shortDescription\":\"x\"}"))
                .andExpect(status().isCreated()).andReturn().getResponse().getContentAsString();
        String id = json.readTree(created).path("data").path("id").asText();
        try {
            String payload = """
                    {
                      "translations": {
                        "en": {"name": "Full Update EN", "shortDescription": "Short EN", "seoTitle": "Full SEO EN", "seoDescription": "Full SEO Desc EN"},
                        "kh": {"name": "ធ្វើបច្ចុប្បន្នភាព", "shortDescription": "ខ្លី KH", "seoTitle": "SEO ខ្មែរ", "seoDescription": "ពិពណ៌នា SEO"}
                      },
                      "sections": [
                        {"sectionKey": "how_to_use", "sectionType": "STEPS", "titleEn": "How", "titleKh": "របៀប", "bodyHtmlEn": "<ol><li>One</li></ol><script>alert(1)</script>", "bodyHtmlKh": "<p>ក</p>", "sortOrder": 1, "visible": true},
                        {"sectionKey": "custom_key", "sectionType": "HTML", "titleEn": "Custom", "bodyHtmlEn": "<p>c</p>", "sortOrder": 0, "visible": true}
                      ],
                      "faqs": [
                        {"questionEn": "Q1?", "questionKh": "សំណួរ?", "answerHtmlEn": "<p>A1</p><script>x()</script>", "answerHtmlKh": "<p>ចម្លើយ</p>", "sortOrder": 1, "active": true}
                      ]
                    }
                    """;
            mvc.perform(admin(put("/api/v1/admin/tools/" + id + "/full")).contentType(MediaType.APPLICATION_JSON).content(payload))
                    .andExpect(status().isOk())
                    .andExpect(jsonPath("$.data.name").value("Full Update EN"));
            String preview = mvc.perform(admin(get("/api/v1/admin/tools/preview/" + slug))).andExpect(status().isOk())
                    .andExpect(jsonPath("$.data.translations.en.name").value("Full Update EN"))
                    .andExpect(jsonPath("$.data.translations.en.seoTitle").value("Full SEO EN"))
                    .andExpect(jsonPath("$.data.translations.kh.shortDescription").value("ខ្លី KH"))
                    .andExpect(jsonPath("$.data.translations.kh.seoTitle").value("SEO ខ្មែរ"))
                    .andExpect(jsonPath("$.data.translations.kh.seoDescription").value("ពិពណ៌នា SEO"))
                    .andExpect(jsonPath("$.data.content.sections.length()").value(2))
                    .andExpect(jsonPath("$.data.content.faqs.length()").value(1))
                    .andReturn().getResponse().getContentAsString();
            assertThat(preview).doesNotContain("<script");
            assertThat(preview).contains("custom_key").doesNotContain("good_to_know").doesNotContain("\"privacy\"");

            // replacing again with a smaller set soft-deletes what is no longer listed; a removed key can come back
            String smaller = "{\"sections\":[{\"sectionKey\":\"about\",\"sectionType\":\"HTML\",\"titleEn\":\"About\",\"bodyHtmlEn\":\"<p>a</p>\",\"sortOrder\":1,\"visible\":true}],\"faqs\":[]}";
            mvc.perform(admin(put("/api/v1/admin/tools/" + id + "/full")).contentType(MediaType.APPLICATION_JSON).content(smaller)).andExpect(status().isOk());
            mvc.perform(admin(get("/api/v1/admin/tools/preview/" + slug))).andExpect(status().isOk())
                    .andExpect(jsonPath("$.data.content.sections.length()").value(1))
                    .andExpect(jsonPath("$.data.content.sections[0].sectionKey").value("about"))
                    .andExpect(jsonPath("$.data.content.faqs.length()").value(0));

            mvc.perform(bearer(put("/api/v1/admin/tools/" + id + "/full").contentType(MediaType.APPLICATION_JSON).content(smaller), newUser().get("token")))
                    .andExpect(status().isForbidden());
        } finally {
            mvc.perform(admin(delete("/api/v1/admin/tools/" + id)));
        }
    }

    @Test
    void previewJobAcceptsAMultiFileBatchExactlyLikeThePublicEndpoint() throws Exception {
        mvc.perform(admin(previewJob("compress-pdf", pdf("a.pdf"), pdf("b.pdf"), pdf("c.pdf")))).andExpect(status().isCreated());
        var call = WORKER.requests.stream().filter(q -> q.uri().startsWith("/v1/process") && q.body().contains("compress-pdf")).findFirst().orElseThrow();
        assertThat(call.body()).contains("a.pdf").contains("b.pdf").contains("c.pdf").contains("maxBatchBytes");
        // the same limits apply: a non-PDF in the batch is refused
        mvc.perform(admin(previewJob("compress-pdf", pdf("a.pdf"), new MockMultipartFile("files", "x.txt", "text/plain", "hi".getBytes()))))
                .andExpect(status().isBadRequest());
    }
}
