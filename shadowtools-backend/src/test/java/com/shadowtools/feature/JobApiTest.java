package com.shadowtools.feature;

import com.fasterxml.jackson.databind.JsonNode;
import com.shadowtools.features.jobs.service.JobService;
import com.shadowtools.support.AbstractApiTest;
import com.shadowtools.support.WorkerStubs;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.MediaType;
import org.springframework.mock.web.MockMultipartFile;
import org.springframework.test.web.servlet.MvcResult;

import java.nio.file.Files;
import java.util.Map;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

class JobApiTest extends AbstractApiTest {

    @Autowired JobService jobService;
    @Autowired com.shadowtools.features.jobs.repository.ProcessingJobRepository jobRepository;

    private String ip() { return "10." + (int) (Math.random() * 250) + "." + (int) (Math.random() * 250) + "." + (int) (Math.random() * 250); }

    @Test
    void mergeEndToEndWithTokenProtectedDownload() throws Exception {
        MvcResult r = mvc.perform(job("merge-pdf", "{}", ip(), pdf("a.pdf"), pdf("b.pdf"))).andExpect(status().isCreated())
                .andExpect(jsonPath("$.data.status").value("COMPLETED")).andExpect(jsonPath("$.data.filename").value("result.pdf")).andReturn();
        JsonNode j = body(r).path("data");
        String url = j.path("downloadUrl").asText();
        assertThat(url).startsWith("/api/v1/public/jobs/" + j.path("id").asText() + "/download?token=");

        MvcResult dl = mvc.perform(get(url)).andExpect(status().isOk())
                .andExpect(header().string("X-Content-Type-Options", "nosniff")).andExpect(header().string("Cache-Control", org.hamcrest.Matchers.containsString("no-store")))
                .andExpect(header().string("Content-Disposition", org.hamcrest.Matchers.containsString("attachment"))).andReturn();
        assertThat(dl.getResponse().getContentAsString()).isEqualTo("%PDF-1.4 RESULT");

        // the worker received: the shared key, the tool, both files, and the plan's limits
        var call = WORKER.requests.stream().filter(q -> q.uri().startsWith("/v1/process")).findFirst().orElseThrow();
        assertThat(call.headers().getFirst("X-Worker-Key")).isEqualTo(WORKER_KEY);
        assertThat(call.body()).contains("name=\"tool\"").contains("merge-pdf").contains("a.pdf").contains("b.pdf").contains("maxPages").contains("15728640");
    }

    @Test
    void downloadNeedsTheExactTokenAndGivesNoOracle() throws Exception {
        JsonNode j = body(mvc.perform(job("merge-pdf", "{}", ip(), pdf("a.pdf"), pdf("b.pdf"))).andReturn()).path("data");
        String id = j.path("id").asText();
        mvc.perform(get("/api/v1/public/jobs/" + id + "/download?token=wrong")).andExpect(status().isNotFound());
        mvc.perform(get("/api/v1/public/jobs/" + id + "/download")).andExpect(status().is4xxClientError());
        mvc.perform(get("/api/v1/public/jobs/" + UUID.randomUUID() + "/download?token=wrong")).andExpect(status().isNotFound());
        String token = j.path("downloadUrl").asText().split("token=")[1];
        mvc.perform(get("/api/v1/public/jobs/" + id + "?token=" + token)).andExpect(status().isOk()).andExpect(jsonPath("$.data.status").value("COMPLETED"))
                .andExpect(jsonPath("$.data.downloadUrl").doesNotExist());   // the token is only ever returned to the creator, once
    }

    @Test
    void expiredResultsAreDeletedFromDiskAndCannotBeDownloaded() throws Exception {
        JsonNode j = body(mvc.perform(job("merge-pdf", "{}", ip(), pdf("a.pdf"), pdf("b.pdf"))).andReturn()).path("data");
        long before = Files.list(RESULT_DIR).count();
        assertThat(before).isGreaterThan(0);
        var job = jobRepository.findById(UUID.fromString(j.path("id").asText())).orElseThrow();
        job.setExpiresAt(java.time.LocalDateTime.now().minusMinutes(1));
        jobRepository.save(job);
        assertThat(jobService.cleanupExpired()).isGreaterThanOrEqualTo(1);
        assertThat(Files.list(RESULT_DIR).count()).isLessThan(before);
        String token = j.path("downloadUrl").asText().split("token=")[1];
        mvc.perform(get("/api/v1/public/jobs/" + j.path("id").asText() + "/download?token=" + token)).andExpect(status().isNotFound());
    }

    @Test
    void validatesToolFileCountAndSize() throws Exception {
        mvc.perform(job("merge-pdf", "{}", ip(), pdf("a.pdf"))).andExpect(status().isBadRequest()).andExpect(jsonPath("$.data.errorCode").value("WRONG_FILE_COUNT"));
        mvc.perform(job("rotate-pdf", "{}", ip())).andExpect(status().isBadRequest()).andExpect(jsonPath("$.data.errorCode").value("WRONG_FILE_COUNT"));
        mvc.perform(job("text-to-pdf", "{\"text\":\"x\"}", ip(), pdf("a.pdf"))).andExpect(status().isBadRequest());
        mvc.perform(job("text-to-pdf", "{\"text\":\"hello\"}", ip())).andExpect(status().isCreated());   // content tools take no file
        byte[] big = new byte[16 * 1024 * 1024];
        mvc.perform(job("rotate-pdf", "{}", ip(), new MockMultipartFile("files", "big.pdf", "application/pdf", big)))
                .andExpect(status().isPayloadTooLarge()).andExpect(jsonPath("$.data.errorCode").value("FILE_TOO_LARGE"));
        mvc.perform(job("rotate-pdf", "{}", ip(), new MockMultipartFile("files", "e.pdf", "application/pdf", new byte[0]))).andExpect(status().isBadRequest());
        mvc.perform(job("rotate-pdf", "[1,2]", ip(), pdf("a.pdf"))).andExpect(status().isBadRequest()).andExpect(jsonPath("$.data.errorCode").value("INVALID_OPTIONS"));
    }

    @Test
    void unknownPlannedAndUnavailableToolsAreRefused() throws Exception {
        mvc.perform(job("no-such-tool", "{}", ip(), pdf("a.pdf"))).andExpect(status().isNotFound());
        mvc.perform(job("compress-image", "{}", ip(), pdf("a.pdf"))).andExpect(status().isConflict()).andExpect(jsonPath("$.data.errorCode").value("TOOL_NOT_AVAILABLE"));
        mvc.perform(job("word-to-pdf", "{}", ip(), pdf("a.docx"))).andExpect(status().isConflict());               // BLOCKED in the catalog
        mvc.perform(job("sign-pdf", "{}", ip(), pdf("a.pdf"))).andExpect(status().isServiceUnavailable())         // implemented, but worker does not report it
                .andExpect(jsonPath("$.data.errorCode").value("TOOL_UNAVAILABLE"));
        assertThat(WORKER.requests.stream().filter(q -> q.uri().startsWith("/v1/process"))).isEmpty();             // never reached the worker
    }

    @Test
    void workerErrorsAreMappedWithoutLeakingInternals() throws Exception {
        WORKER.respond(WorkerStubs.error(422, "PDF_INVALID", "This file is not a valid PDF or is damaged."));
        mvc.perform(job("rotate-pdf", "{}", ip(), pdf("a.pdf"))).andExpect(status().isUnprocessableEntity())
                .andExpect(jsonPath("$.message").value("This file is not a valid PDF or is damaged.")).andExpect(jsonPath("$.data.errorCode").value("PDF_INVALID"));
        WORKER.respond(WorkerStubs.error(504, "TIMEOUT", "Processing took too long and was stopped."));
        mvc.perform(job("rotate-pdf", "{}", ip(), pdf("a.pdf"))).andExpect(status().isGatewayTimeout());
        // a 500 / 401 from the worker is OUR problem: show a generic message, never the worker's text
        WORKER.respond(WorkerStubs.error(500, "INTERNAL_ERROR", "Traceback /srv/secret/path"));
        MvcResult r = mvc.perform(job("rotate-pdf", "{}", ip(), pdf("a.pdf"))).andExpect(status().isServiceUnavailable()).andReturn();
        assertThat(r.getResponse().getContentAsString()).doesNotContain("Traceback").doesNotContain("secret");
        WORKER.respond(WorkerStubs.error(401, "UNAUTHORIZED", "Unauthorized"));
        mvc.perform(job("rotate-pdf", "{}", ip(), pdf("a.pdf"))).andExpect(status().isServiceUnavailable()).andExpect(jsonPath("$.data.errorCode").value("WORKER_UNAVAILABLE"));
    }

    @Test
    void failedJobsAreRecordedAndDoNotConsumeQuota() throws Exception {
        String ip = ip();
        WORKER.respond(WorkerStubs.error(422, "PDF_INVALID", "bad pdf"));
        for (int i = 0; i < 12; i++) mvc.perform(job("rotate-pdf", "{}", ip, pdf("a.pdf"))).andExpect(status().isUnprocessableEntity());
        WORKER.respond(WorkerStubs.ok());
        mvc.perform(job("rotate-pdf", "{}", ip, pdf("a.pdf"))).andExpect(status().isCreated());       // still allowed: failures are free
        MvcResult jobs = mvc.perform(admin(post("/api/v1/admin/jobs/all")).contentType(MediaType.APPLICATION_JSON).content("{\"status\":\"FAILED\",\"pageSize\":50}")).andReturn();
        assertThat(body(jobs).path("data").path("totalElements").asInt()).isGreaterThanOrEqualTo(12);
        assertThat(body(jobs).path("data").path("content").get(0).path("errorCode").asText()).isEqualTo("PDF_INVALID");
    }

    @Test
    void anonymousDailyQuotaIsEnforcedPerVisitorAndReportedByUsageEndpoint() throws Exception {
        String ip = ip();
        for (int i = 0; i < 10; i++) mvc.perform(job("rotate-pdf", "{}", ip, pdf("a.pdf"))).andExpect(status().isCreated());
        mvc.perform(job("rotate-pdf", "{}", ip, pdf("a.pdf"))).andExpect(status().isTooManyRequests()).andExpect(jsonPath("$.data.errorCode").value("QUOTA_EXCEEDED"));
        mvc.perform(get("/api/v1/public/usage").with(r -> { r.setRemoteAddr(ip); return r; })).andExpect(jsonPath("$.data.plan").value("FREE"))
                .andExpect(jsonPath("$.data.used" + "Today").value(10)).andExpect(jsonPath("$.data.remaining").value(0));
        mvc.perform(job("rotate-pdf", "{}", ip(), pdf("a.pdf"))).andExpect(status().isCreated());   // a different visitor is unaffected
        // spoofing X-Forwarded-For must NOT give a fresh allowance
        mvc.perform(job("rotate-pdf", "{}", ip, pdf("a.pdf")).header("X-Forwarded-For", "1.2.3.4")).andExpect(status().isTooManyRequests());
    }

    @Test
    void proPlanRaisesLimitsAndUnlocksPremiumTools() throws Exception {
        var user = newUser();
        String premiumTool = toolId("watermark-pdf");
        mvc.perform(admin(put("/api/v1/admin/tools/" + premiumTool)).contentType(MediaType.APPLICATION_JSON).content("{\"premium\":true}")).andExpect(status().isOk());
        // FREE user and anonymous visitors are blocked from a premium tool
        mvc.perform(bearer(job("watermark-pdf", "{}", ip(), pdf("a.pdf")), user.get("token"))).andExpect(status().isPaymentRequired())
                .andExpect(jsonPath("$.data.errorCode").value("PLAN_REQUIRED"));
        mvc.perform(job("watermark-pdf", "{}", ip(), pdf("a.pdf"))).andExpect(status().isPaymentRequired());
        // admin grants PRO (manual provider)
        mvc.perform(admin(post("/api/v1/admin/subscriptions/grant")).contentType(MediaType.APPLICATION_JSON)
                .content(json.writeValueAsString(Map.of("userId", user.get("id"), "plan", "PRO", "months", 1)))).andExpect(status().isOk());
        mvc.perform(bearer(job("watermark-pdf", "{}", ip(), pdf("a.pdf")), user.get("token"))).andExpect(status().isCreated());
        // PRO allows a 20 MB file that FREE rejects, and the worker is told the larger limits
        mvc.perform(bearer(job("rotate-pdf", "{}", ip(), new MockMultipartFile("files", "big.pdf", "application/pdf", new byte[20 * 1024 * 1024])), user.get("token")))
                .andExpect(status().isCreated());
        assertThat(WORKER.requests.stream().anyMatch(q -> q.body().contains("104857600"))).isTrue();
        mvc.perform(bearer(get("/api/v1/public/usage"), user.get("token"))).andExpect(jsonPath("$.data.plan").value("PRO")).andExpect(jsonPath("$.data.adsEnabled").value(false));
        mvc.perform(admin(put("/api/v1/admin/tools/" + premiumTool)).contentType(MediaType.APPLICATION_JSON).content("{\"premium\":false}")).andExpect(status().isOk());
    }

    @Test
    void signedInUsersSeeTheirOwnHistoryOnly() throws Exception {
        var a = newUser();
        var b = newUser();
        mvc.perform(bearer(job("rotate-pdf", "{}", ip(), pdf("a.pdf")), a.get("token"))).andExpect(status().isCreated());
        mvc.perform(bearer(job("rotate-pdf", "{}", ip(), pdf("a.pdf")), a.get("token"))).andExpect(status().isCreated());
        MvcResult mine = mvc.perform(bearer(post("/api/v1/account/jobs/all").contentType(MediaType.APPLICATION_JSON).content("{}"), a.get("token"))).andReturn();
        assertThat(body(mine).path("data").path("totalElements").asInt()).isEqualTo(2);
        assertThat(body(mine).path("data").path("content").get(0).path("downloadUrl").isNull()).isTrue();
        MvcResult theirs = mvc.perform(bearer(post("/api/v1/account/jobs/all").contentType(MediaType.APPLICATION_JSON).content("{}"), b.get("token"))).andReturn();
        assertThat(body(theirs).path("data").path("totalElements").asInt()).isZero();
        mvc.perform(post("/api/v1/account/jobs/all").contentType(MediaType.APPLICATION_JSON).content("{}")).andExpect(status().isUnauthorized());
        mvc.perform(bearer(post("/api/v1/admin/jobs/all").contentType(MediaType.APPLICATION_JSON).content("{}"), a.get("token"))).andExpect(status().isForbidden());
    }

    @Test
    void adminDashboardReportsJobsAndWorkerState() throws Exception {
        mvc.perform(job("rotate-pdf", "{}", ip(), pdf("a.pdf"))).andExpect(status().isCreated());
        JsonNode d = body(mvc.perform(admin(get("/api/v1/admin/dashboard"))).andExpect(status().isOk()).andReturn()).path("data");
        assertThat(d.path("workerReachable").asBoolean()).isTrue();
        assertThat(d.path("jobsLast24h").asInt()).isGreaterThanOrEqualTo(1);
        assertThat(d.path("toolsByStatus").path("PLANNED").asInt()).isEqualTo(285);
        assertThat(d.path("topTools7d")).isNotEmpty();
    }
}
