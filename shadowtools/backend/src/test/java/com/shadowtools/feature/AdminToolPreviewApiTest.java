package com.shadowtools.feature;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.multipart;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.shadowtools.features.masterdata.repository.ToolDefinitionRepository;
import com.shadowtools.support.AbstractApiTest;
import com.shadowtools.support.WorkerStubs;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.MediaType;
import org.springframework.mock.web.MockMultipartFile;
import org.springframework.test.web.servlet.request.MockMultipartHttpServletRequestBuilder;

/**
 * Admin preview & live test must reach tools that are NOT public, without ever loosening the public
 * endpoints.
 */
class AdminToolPreviewApiTest extends AbstractApiTest {

    @Autowired ToolDefinitionRepository toolRepository;

    @BeforeEach
    void runThroughTheWorker() {
        // powerpoint-to-images runs in the browser now; the worker preview path is tested through it
        useWorkerStrategy("powerpoint-to-images");
    }

    @AfterEach
    void restoreBrowserStrategy() {
        useBrowserStrategy("powerpoint-to-images");
    }

    private MockMultipartHttpServletRequestBuilder previewJob(
            String tool, MockMultipartFile... files) {
        MockMultipartHttpServletRequestBuilder b = multipart("/api/v1/admin/tools/preview/jobs");
        b.param("tool", tool);
        b.param("options", "{}");
        for (MockMultipartFile f : files) b.file(f);
        return b;
    }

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
        mvc.perform(multipart("/api/v1/admin/tools/preview/jobs").param("tool", "merge-pdf"))
                .andExpect(status().isUnauthorized());
        mvc.perform(admin(get("/api/v1/admin/tools/preview/does-not-exist")))
                .andExpect(status().isNotFound());
    }

    @Test
    void plannedToolIsPreviewableByAdminButStillHiddenAndRejectedPublicly() throws Exception {
        WORKER.respond(WorkerStubs.ok());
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
            mvc.perform(job("powerpoint-to-images", "{}", "10.9.9.9", presentation()))
                    .andExpect(status().is4xxClientError());

            long before = toolRepository.findBySlug("powerpoint-to-images").get(0).getUseCount();
            mvc.perform(admin(previewJob("powerpoint-to-images", presentation())))
                    .andExpect(status().isCreated())
                    .andExpect(jsonPath("$.data.status").value("COMPLETED"))
                    .andExpect(jsonPath("$.data.downloadUrl").exists());
            assertThat(toolRepository.findBySlug("powerpoint-to-images").get(0).getUseCount())
                    .isEqualTo(before); // admin test runs are not public usage
        } finally {
            setStatus("powerpoint-to-images", "READY");
        }
    }

    @Test
    void previewJobReportsToolUnavailableWhenTheEngineIsMissingOnTheWorker() throws Exception {
        WORKER.respond(WorkerStubs.rendererUnavailable());
        // the worker reports powerpoint-to-images (SERVER_WORKER) as unavailable
        mvc.perform(admin(get("/api/v1/admin/tools/preview/powerpoint-to-images")))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.engineAvailable").value(false))
                .andExpect(jsonPath("$.data.publiclyVisible").value(false));
        mvc.perform(
                        admin(
                                previewJob(
                                        "powerpoint-to-images",
                                        new MockMultipartFile(
                                                "files",
                                                "a.pptx",
                                                "application/octet-stream",
                                                "x".getBytes()))))
                .andExpect(status().isServiceUnavailable())
                .andExpect(jsonPath("$.data.errorCode").value("TOOL_UNAVAILABLE"));
        int publicStatus =
                mvc.perform(job("powerpoint-to-images", "{}", "10.9.9.8", pdf("a.pdf")))
                        .andReturn()
                        .getResponse()
                        .getStatus();
        assertThat(publicStatus).isIn(404, 409, 503); // the public endpoint never runs it
    }

    @Test
    void newToolGetsStarterContentAndTranslationsDefinitionAndHiddenSectionsWork()
            throws Exception {
        String catId =
                body(mvc.perform(admin(get("/api/v1/admin/catalogs"))).andReturn())
                        .path("data")
                        .get(0)
                        .path("id")
                        .asText();
        String slug = "preview-test-" + uid();
        String created =
                mvc.perform(
                                admin(post("/api/v1/admin/tools"))
                                        .contentType(MediaType.APPLICATION_JSON)
                                        .content(
                                                "{\"catalogId\":\""
                                                        + catId
                                                        + "\",\"name\":\"Preview Test\",\"slug\":\""
                                                        + slug
                                                        + "\",\"shortDescription\":\"A test"
                                                        + " tool\"}"))
                        .andExpect(status().isCreated())
                        .andReturn()
                        .getResponse()
                        .getContentAsString();
        String id = json.readTree(created).path("data").path("id").asText();
        try {
            // starter sections were seeded for the new tool
            mvc.perform(admin(get("/api/v1/admin/tools/preview/" + slug)))
                    .andExpect(status().isOk())
                    .andExpect(
                            jsonPath("$.data.content.sections[0].sectionKey").value("how_to_use"))
                    .andExpect(jsonPath("$.data.content.sections.length()").value(4))
                    .andExpect(jsonPath("$.data.translations.en.name").value("Preview Test"));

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

    @Test
    void previewRejectsBrowserProcessing() throws Exception {
        mvc.perform(admin(previewJob("compress-pdf", pdf("a.pdf"))))
                .andExpect(status().isUnprocessableEntity());
        assertThat(WORKER.requests.stream().filter(q -> q.getUri().startsWith("/v1/process")))
                .isEmpty();
    }
}
