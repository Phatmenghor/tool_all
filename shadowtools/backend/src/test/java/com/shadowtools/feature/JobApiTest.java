package com.shadowtools.feature;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.header;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.fasterxml.jackson.databind.JsonNode;
import com.shadowtools.features.jobs.repository.ProcessingJobRepository;
import com.shadowtools.features.jobs.service.JobService;
import com.shadowtools.support.AbstractApiTest;
import com.shadowtools.support.WorkerStubs;
import org.hamcrest.Matchers;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.MediaType;
import org.springframework.mock.web.MockMultipartFile;
import org.springframework.test.web.servlet.MvcResult;

import java.nio.file.Files;
import java.time.LocalDateTime;
import java.util.UUID;

class JobApiTest extends AbstractApiTest {

    @Autowired JobService jobService;
    @Autowired ProcessingJobRepository jobRepository;

    private String ip() {
        return "10."
                + (int) (Math.random() * 250)
                + "."
                + (int) (Math.random() * 250)
                + "."
                + (int) (Math.random() * 250);
    }

    @BeforeEach
    void enableRenderer() {
        WORKER.respond(WorkerStubs.ok());
        // powerpoint-to-images runs in the browser now; the worker pipeline is tested through it
        useWorkerStrategy("powerpoint-to-images");
    }

    @AfterEach
    void restoreBrowserStrategy() {
        useBrowserStrategy("powerpoint-to-images");
    }

    @Test
    void rendererEndToEndWithTokenProtectedDownload() throws Exception {
        MvcResult r =
                mvc.perform(job("powerpoint-to-images", "{}", ip(), presentation()))
                        .andExpect(status().isCreated())
                        .andExpect(jsonPath("$.data.status").value("COMPLETED"))
                        .andExpect(jsonPath("$.data.filename").value("slides.zip"))
                        .andReturn();
        JsonNode j = body(r).path("data");
        String url = j.path("downloadUrl").asText();
        assertThat(url)
                .startsWith("/api/v1/public/jobs/" + j.path("id").asText() + "/download?token=");

        MvcResult dl =
                mvc.perform(get(url))
                        .andExpect(status().isOk())
                        .andExpect(header().string("X-Content-Type-Options", "nosniff"))
                        .andExpect(
                                header().string(
                                                "Cache-Control",
                                                Matchers.containsString("no-store")))
                        .andExpect(
                                header().string(
                                                "Content-Disposition",
                                                Matchers.containsString("attachment")))
                        .andReturn();
        assertThat(dl.getResponse().getContentAsString()).isEqualTo("STUB SLIDE ARCHIVE");

        // the worker received: the shared key, the tool, the presentation, and the configured
        // limits
        var call =
                WORKER.requests.stream()
                        .filter(q -> q.getUri().startsWith("/v1/process"))
                        .findFirst()
                        .orElseThrow();
        assertThat(call.getHeaders().getFirst("X-Worker-Key")).isEqualTo(WORKER_KEY);
        assertThat(call.getBody())
                .contains("name=\"tool\"")
                .contains("powerpoint-to-images")
                .contains("slides.pptx")
                .contains("maxPages")
                .contains("15728640");
    }

    @Test
    void browserJobsNeverReachWorker() throws Exception {
        mvc.perform(job("merge-pdf", "{}", ip(), pdf("a.pdf"), pdf("b.pdf")))
                .andExpect(status().isUnprocessableEntity());
        assertThat(WORKER.requests.stream().filter(q -> q.getUri().startsWith("/v1/process")))
                .isEmpty();
    }

    @Test
    void downloadNeedsTheExactTokenAndGivesNoOracle() throws Exception {
        JsonNode j =
                body(mvc.perform(job("powerpoint-to-images", "{}", ip(), presentation()))
                                .andReturn())
                        .path("data");
        String id = j.path("id").asText();
        mvc.perform(get("/api/v1/public/jobs/" + id + "/download?token=wrong"))
                .andExpect(status().isNotFound());
        mvc.perform(get("/api/v1/public/jobs/" + id + "/download"))
                .andExpect(status().is4xxClientError());
        mvc.perform(get("/api/v1/public/jobs/" + UUID.randomUUID() + "/download?token=wrong"))
                .andExpect(status().isNotFound());
        String token = j.path("downloadUrl").asText().split("token=")[1];
        mvc.perform(get("/api/v1/public/jobs/" + id + "?token=" + token))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.status").value("COMPLETED"))
                .andExpect(
                        jsonPath("$.data.downloadUrl")
                                .doesNotExist()); // the token is only ever returned to the creator,
        // once
    }

    @Test
    void expiredResultsAreDeletedFromDiskAndCannotBeDownloaded() throws Exception {
        JsonNode j =
                body(mvc.perform(job("powerpoint-to-images", "{}", ip(), presentation()))
                                .andReturn())
                        .path("data");
        long before = Files.list(RESULT_DIR).count();
        assertThat(before).isGreaterThan(0);
        var job = jobRepository.findById(UUID.fromString(j.path("id").asText())).orElseThrow();
        job.setExpiresAt(LocalDateTime.now().minusMinutes(1));
        jobRepository.save(job);
        assertThat(jobService.cleanupExpired()).isGreaterThanOrEqualTo(1);
        assertThat(Files.list(RESULT_DIR).count()).isLessThan(before);
        String token = j.path("downloadUrl").asText().split("token=")[1];
        mvc.perform(
                        get(
                                "/api/v1/public/jobs/"
                                        + j.path("id").asText()
                                        + "/download?token="
                                        + token))
                .andExpect(status().isNotFound());
    }

    @Test
    void validatesToolFileCountAndSize() throws Exception {
        mvc.perform(job("powerpoint-to-images", "{}", ip(), presentation(), presentation()))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.data.errorCode").value("WRONG_FILE_COUNT"));
        mvc.perform(job("powerpoint-to-images", "{}", ip()))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.data.errorCode").value("WRONG_FILE_COUNT"));
        byte[] big = new byte[16 * 1024 * 1024];
        mvc.perform(
                        job(
                                "powerpoint-to-images",
                                "{}",
                                ip(),
                                new MockMultipartFile("files", "big.pdf", "application/pdf", big)))
                .andExpect(status().isPayloadTooLarge())
                .andExpect(jsonPath("$.data.errorCode").value("FILE_TOO_LARGE"));
        mvc.perform(
                        job(
                                "powerpoint-to-images",
                                "{}",
                                ip(),
                                new MockMultipartFile(
                                        "files", "e.pdf", "application/pdf", new byte[0])))
                .andExpect(status().isBadRequest());
        mvc.perform(job("powerpoint-to-images", "[1,2]", ip(), presentation()))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.data.errorCode").value("INVALID_OPTIONS"));
    }

    @Test
    void unknownPlannedAndUnavailableToolsAreRefused() throws Exception {
        WORKER.respond(WorkerStubs.rendererUnavailable());
        mvc.perform(job("no-such-tool", "{}", ip(), presentation()))
                .andExpect(status().isNotFound());
        mvc.perform(job("summarize-pdf", "{}", ip(), presentation()))
                .andExpect(status().isNotFound());
        mvc.perform(job("optimize-pdf", "{}", ip(), presentation()))
                .andExpect(status().isNotFound()); // archived
        mvc.perform(job("powerpoint-to-images", "{}", ip(), presentation()))
                .andExpect(
                        status().isServiceUnavailable()) // implemented SERVER_WORKER tool, but stub
                // worker does not report it
                .andExpect(jsonPath("$.data.errorCode").value("TOOL_UNAVAILABLE"));
        assertThat(WORKER.requests.stream().filter(q -> q.getUri().startsWith("/v1/process")))
                .isEmpty(); // never reached the worker
    }

    @Test
    void workerErrorsAreMappedWithoutLeakingInternals() throws Exception {
        WORKER.respond(
                WorkerStubs.error(
                        422, "PDF_INVALID", "This file is not a valid PDF or is damaged."));
        mvc.perform(job("powerpoint-to-images", "{}", ip(), presentation()))
                .andExpect(status().isUnprocessableEntity())
                .andExpect(
                        jsonPath("$.message").value("This file is not a valid PDF or is damaged."))
                .andExpect(jsonPath("$.data.errorCode").value("PDF_INVALID"));
        WORKER.respond(
                WorkerStubs.error(504, "TIMEOUT", "Processing took too long and was stopped."));
        mvc.perform(job("powerpoint-to-images", "{}", ip(), presentation()))
                .andExpect(status().isGatewayTimeout());
        // a 500 / 401 from the worker is OUR problem: show a generic message, never the worker's
        // text
        WORKER.respond(WorkerStubs.error(500, "INTERNAL_ERROR", "Traceback /srv/secret/path"));
        MvcResult r =
                mvc.perform(job("powerpoint-to-images", "{}", ip(), presentation()))
                        .andExpect(status().isServiceUnavailable())
                        .andReturn();
        assertThat(r.getResponse().getContentAsString())
                .doesNotContain("Traceback")
                .doesNotContain("secret");
        WORKER.respond(WorkerStubs.error(401, "UNAUTHORIZED", "Unauthorized"));
        mvc.perform(job("powerpoint-to-images", "{}", ip(), presentation()))
                .andExpect(status().isServiceUnavailable())
                .andExpect(jsonPath("$.data.errorCode").value("WORKER_UNAVAILABLE"));
    }

    @Test
    void failedJobsAreRecordedAndDoNotConsumeQuota() throws Exception {
        String ip = ip();
        WORKER.respond(WorkerStubs.error(422, "PDF_INVALID", "bad pdf"));
        for (int i = 0; i < 12; i++)
            mvc.perform(job("powerpoint-to-images", "{}", ip, presentation()))
                    .andExpect(status().isUnprocessableEntity());
        WORKER.respond(WorkerStubs.ok());
        mvc.perform(job("powerpoint-to-images", "{}", ip, presentation()))
                .andExpect(status().isCreated()); // still allowed: failures are free
    }

    @Test
    void signedInUsersSeeTheirOwnHistoryOnly() throws Exception {
        var a = newUser();
        var b = newUser();
        mvc.perform(bearer(job("powerpoint-to-images", "{}", ip(), presentation()), a.get("token")))
                .andExpect(status().isCreated());
        mvc.perform(bearer(job("powerpoint-to-images", "{}", ip(), presentation()), a.get("token")))
                .andExpect(status().isCreated());
        MvcResult mine =
                mvc.perform(
                                bearer(
                                        post("/api/v1/account/jobs/all")
                                                .contentType(MediaType.APPLICATION_JSON)
                                                .content("{}"),
                                        a.get("token")))
                        .andReturn();
        assertThat(body(mine).path("data").path("totalElements").asInt()).isEqualTo(2);
        assertThat(body(mine).path("data").path("content").get(0).path("downloadUrl").isNull())
                .isTrue();
        MvcResult theirs =
                mvc.perform(
                                bearer(
                                        post("/api/v1/account/jobs/all")
                                                .contentType(MediaType.APPLICATION_JSON)
                                                .content("{}"),
                                        b.get("token")))
                        .andReturn();
        assertThat(body(theirs).path("data").path("totalElements").asInt()).isZero();
        mvc.perform(
                        post("/api/v1/account/jobs/all")
                                .contentType(MediaType.APPLICATION_JSON)
                                .content("{}"))
                .andExpect(status().isUnauthorized());
    }

    @Test
    void adminDashboardReportsJobsAndWorkerState() throws Exception {
        mvc.perform(job("powerpoint-to-images", "{}", ip(), presentation()))
                .andExpect(status().isCreated());
        JsonNode d =
                body(mvc.perform(admin(get("/api/v1/admin/dashboard")))
                                .andExpect(status().isOk())
                                .andReturn())
                        .path("data");
        assertThat(d.path("workerReachable").asBoolean()).isTrue();
        assertThat(d.path("jobsLast24h").asInt()).isGreaterThanOrEqualTo(1);
        assertThat(d.path("toolsByStatus").path("READY").asInt()).isEqualTo(292);
        assertThat(d.path("topTools7d")).isNotEmpty();
    }

    @Test
    void singleFileJobKeepsThePerFileOutputCeiling() throws Exception {
        mvc.perform(job("powerpoint-to-images", "{}", ip(), presentation()))
                .andExpect(status().isCreated());
        var call =
                WORKER.requests.stream()
                        .filter(
                                q ->
                                        q.getUri().startsWith("/v1/process")
                                                && q.getBody().contains("powerpoint-to-images"))
                        .findFirst()
                        .orElseThrow();
        assertThat(call.getBody())
                .contains("\"maxOutputBytes\":62914560"); // 4 x 15 MB, unchanged for a single file
    }
}
