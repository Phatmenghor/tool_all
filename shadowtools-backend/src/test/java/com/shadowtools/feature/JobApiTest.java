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

        // the worker received: the shared key, the tool, both files, and the configured limits
        var call = WORKER.requests.stream().filter(q -> q.uri().startsWith("/v1/process")).findFirst().orElseThrow();
        assertThat(call.headers().getFirst("X-Worker-Key")).isEqualTo(WORKER_KEY);
        assertThat(call.body()).contains("name=\"tool\"").contains("merge-pdf").contains("a.pdf").contains("b.pdf").contains("maxPages").contains("15728640");
    }

    private MockMultipartFile image(String name, String format, String mime) throws Exception {
        var img = new java.awt.image.BufferedImage(40, 30, java.awt.image.BufferedImage.TYPE_INT_RGB);
        var out = new java.io.ByteArrayOutputStream();
        javax.imageio.ImageIO.write(img, format, out);
        return new MockMultipartFile("files", name, mime, out.toByteArray());
    }

    @Test
    void imageToolJobIsAcceptedAndForwardedToTheWorker() throws Exception {
        mvc.perform(job("jpg-to-png", "{}", ip(), image("photo.jpg", "jpg", "image/jpeg"))).andExpect(status().isCreated())
                .andExpect(jsonPath("$.data.status").value("COMPLETED"));
        var call = WORKER.requests.stream().filter(q -> q.uri().startsWith("/v1/process") && q.body().contains("jpg-to-png")).findFirst().orElseThrow();
        assertThat(call.body()).contains("name=\"tool\"").contains("photo.jpg");
    }

    @Test
    void developerToolJobTakesTextOnlyAndIsForwardedToTheWorker() throws Exception {
        mvc.perform(job("json-formatter", "{\"input\":\"{\\\"a\\\":1}\",\"indent\":\"2\"}", ip())).andExpect(status().isCreated())
                .andExpect(jsonPath("$.data.status").value("COMPLETED"));
        var call = WORKER.requests.stream().filter(q -> q.uri().startsWith("/v1/process") && q.body().contains("json-formatter")).findFirst().orElseThrow();
        assertThat(call.body()).contains("name=\"tool\"").contains("name=\"options\"").contains("indent");
        // a developer tool does not accept an uploaded file
        mvc.perform(job("json-formatter", "{\"input\":\"{}\"}", ip(), pdf("a.pdf"))).andExpect(status().isBadRequest());
    }

    @Test
    void textToolJobTakesTextOnlyAndIsForwardedToTheWorker() throws Exception {
        mvc.perform(job("remove-extra-spaces", "{\"input\":\"a    b\",\"trimLines\":true}", ip())).andExpect(status().isCreated())
                .andExpect(jsonPath("$.data.status").value("COMPLETED"));
        var call = WORKER.requests.stream().filter(q -> q.uri().startsWith("/v1/process") && q.body().contains("remove-extra-spaces")).findFirst().orElseThrow();
        assertThat(call.body()).contains("name=\"tool\"").contains("name=\"options\"").contains("trimLines");
        // a text tool does not accept an uploaded file
        mvc.perform(job("remove-extra-spaces", "{\"input\":\"a\"}", ip(), pdf("a.pdf"))).andExpect(status().isBadRequest());
    }

    @Test
    void imageToolRejectsWrongExtensionAndFakeImages() throws Exception {
        // a PDF is not an accepted type for an image tool
        mvc.perform(job("jpg-to-png", "{}", ip(), pdf("doc.pdf"))).andExpect(status().isBadRequest());
        // a PDF renamed to .jpg fails the content-signature check
        mvc.perform(job("jpg-to-png", "{}", ip(), new MockMultipartFile("files", "fake.jpg", "image/jpeg", "%PDF-1.4 fake".getBytes()))).andExpect(status().isBadRequest());
        // a PNG uploaded to a JPG-only tool is refused
        mvc.perform(job("jpg-to-png", "{}", ip(), image("a.png", "png", "image/png"))).andExpect(status().isBadRequest());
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
        mvc.perform(job("json-formatter", "{\"input\":\"{}\"}", ip(), pdf("a.pdf"))).andExpect(status().isBadRequest());
        mvc.perform(job("json-formatter", "{\"input\":\"{\\\"hello\\\":1}\"}", ip())).andExpect(status().isCreated());   // content tools take no file
        byte[] big = new byte[16 * 1024 * 1024];
        mvc.perform(job("rotate-pdf", "{}", ip(), new MockMultipartFile("files", "big.pdf", "application/pdf", big)))
                .andExpect(status().isPayloadTooLarge()).andExpect(jsonPath("$.data.errorCode").value("FILE_TOO_LARGE"));
        mvc.perform(job("rotate-pdf", "{}", ip(), new MockMultipartFile("files", "e.pdf", "application/pdf", new byte[0]))).andExpect(status().isBadRequest());
        mvc.perform(job("rotate-pdf", "[1,2]", ip(), pdf("a.pdf"))).andExpect(status().isBadRequest()).andExpect(jsonPath("$.data.errorCode").value("INVALID_OPTIONS"));
    }

    @Test
    void unknownPlannedAndUnavailableToolsAreRefused() throws Exception {
        mvc.perform(job("no-such-tool", "{}", ip(), pdf("a.pdf"))).andExpect(status().isNotFound());
        mvc.perform(job("summarize-pdf", "{}", ip(), pdf("a.pdf"))).andExpect(status().isNotFound());
        mvc.perform(job("optimize-pdf", "{}", ip(), pdf("a.pdf"))).andExpect(status().isNotFound()); // archived
        mvc.perform(job("powerpoint-to-images", "{}", ip(), pdf("a.pdf"))).andExpect(status().isServiceUnavailable())          // implemented SERVER_PYTHON tool, but stub worker does not report it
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
    }

    @Test
    void adminDashboardReportsJobsAndWorkerState() throws Exception {
        mvc.perform(job("rotate-pdf", "{}", ip(), pdf("a.pdf"))).andExpect(status().isCreated());
        JsonNode d = body(mvc.perform(admin(get("/api/v1/admin/dashboard"))).andExpect(status().isOk()).andReturn()).path("data");
        assertThat(d.path("workerReachable").asBoolean()).isTrue();
        assertThat(d.path("jobsLast24h").asInt()).isGreaterThanOrEqualTo(1);
        assertThat(d.path("toolsByStatus").path("READY").asInt()).isEqualTo(291);
        assertThat(d.path("topTools7d")).isNotEmpty();
    }

    // ───────────────────────── multi-file batches ─────────────────────────

    @Test
    void multiFilePdfToolForwardsEveryFileAndBatchLimitsToTheWorker() throws Exception {
        mvc.perform(job("compress-pdf", "{}", ip(), pdf("a.pdf"), pdf("b.pdf"), pdf("c.pdf"))).andExpect(status().isCreated())
                .andExpect(jsonPath("$.data.status").value("COMPLETED"));
        var call = WORKER.requests.stream().filter(q -> q.uri().startsWith("/v1/process") && q.body().contains("compress-pdf")).findFirst().orElseThrow();
        assertThat(call.body()).contains("a.pdf").contains("b.pdf").contains("c.pdf");
        // batch ceilings are passed to the worker: combined input 20 MB and combined result 80 MB (see application-test.yaml)
        assertThat(call.body()).contains("\"maxBatchBytes\":20971520").contains("\"maxOutputBytes\":83886080");
    }

    @Test
    void singleFileJobKeepsThePerFileOutputCeiling() throws Exception {
        mvc.perform(job("compress-pdf", "{}", ip(), pdf("only.pdf"))).andExpect(status().isCreated());
        var call = WORKER.requests.stream().filter(q -> q.uri().startsWith("/v1/process") && q.body().contains("compress-pdf")).findFirst().orElseThrow();
        assertThat(call.body()).contains("\"maxOutputBytes\":62914560");   // 4 x 15 MB, unchanged for a single file
    }

    @Test
    void multiFileResultMetaItemsAreReturnedOnTheJobResponse() throws Exception {
        WORKER.respond(WorkerStubs.okWithMeta("{\"filesCount\":2,\"succeeded\":2,\"failed\":0,\"items\":[{\"input\":\"a.pdf\",\"output\":\"a_compressed.pdf\",\"sizeBytes\":10,\"status\":\"ok\"},{\"input\":\"b.pdf\",\"output\":\"b_compressed.pdf\",\"sizeBytes\":12,\"status\":\"ok\"}]}"));
        JsonNode j = body(mvc.perform(job("compress-pdf", "{}", ip(), pdf("a.pdf"), pdf("b.pdf"))).andExpect(status().isCreated()).andReturn()).path("data");
        JsonNode meta = new com.fasterxml.jackson.databind.ObjectMapper().readTree(j.path("metaJson").asText());
        assertThat(meta.path("filesProcessed").asInt(meta.path("filesCount").asInt())).isEqualTo(2);
        assertThat(meta.path("items")).hasSize(2);
        assertThat(meta.path("items").get(1).path("output").asText()).isEqualTo("b_compressed.pdf");
    }

    @Test
    void oversizedMetaIsSlimmedInsteadOfFailingTheJob() throws Exception {
        StringBuilder items = new StringBuilder();
        for (int i = 0; i < 100; i++) {
            if (i > 0) items.append(',');
            items.append("{\"input\":\"file").append(i).append(".pdf\",\"output\":\"file").append(i).append("_compressed.pdf\",\"sizeBytes\":1,\"status\":\"ok\",\"meta\":{\"note\":\"")
                    .append("x".repeat(250)).append("\"}}");
        }
        WORKER.respond(WorkerStubs.okWithMeta("{\"filesCount\":100,\"items\":[" + items + "]}"));
        JsonNode j = body(mvc.perform(job("compress-pdf", "{}", ip(), pdf("a.pdf"), pdf("b.pdf"))).andExpect(status().isCreated()).andReturn()).path("data");
        String metaJson = j.path("metaJson").asText();
        assertThat(metaJson.length()).isLessThanOrEqualTo(20000);
        JsonNode meta = new com.fasterxml.jackson.databind.ObjectMapper().readTree(metaJson);
        assertThat(meta.path("filesCount").asInt()).isEqualTo(100);
        assertThat(meta.path("items").size() == 100 && !meta.path("items").get(0).has("meta") || meta.path("itemsOmitted").asBoolean()).isTrue();
    }

    @Test
    void batchTotalAboveTheCeilingIsRejectedWithoutReachingTheWorker() throws Exception {
        byte[] twelveMb = new byte[12 * 1024 * 1024];   // each file is under the 15 MB per-file limit, together they exceed the 20 MB batch ceiling
        System.arraycopy("%PDF-1.4".getBytes(), 0, twelveMb, 0, 8);
        mvc.perform(job("compress-pdf", "{}", ip(), new MockMultipartFile("files", "a.pdf", "application/pdf", twelveMb), new MockMultipartFile("files", "b.pdf", "application/pdf", twelveMb)))
                .andExpect(status().isPayloadTooLarge()).andExpect(jsonPath("$.data.errorCode").value("BATCH_TOO_LARGE"));
        assertThat(WORKER.requests.stream().filter(q -> q.uri().startsWith("/v1/process"))).isEmpty();
    }

    @Test
    void multiFileStillEnforcesPerFileTypeAndSizeRules() throws Exception {
        mvc.perform(job("compress-pdf", "{}", ip(), pdf("a.pdf"), new MockMultipartFile("files", "note.txt", "text/plain", "hello".getBytes())))
                .andExpect(status().isBadRequest()).andExpect(jsonPath("$.data.errorCode").value("UNSUPPORTED_FILE_TYPE"));
        mvc.perform(job("compress-pdf", "{}", ip(), pdf("a.pdf"), new MockMultipartFile("files", "fake.pdf", "application/pdf", "not a pdf at all".getBytes())))
                .andExpect(status().isBadRequest()).andExpect(jsonPath("$.data.errorCode").value("INVALID_FILE_SIGNATURE"));
        mvc.perform(job("compress-pdf", "{}", ip(), pdf("a.pdf"), new MockMultipartFile("files", "big.pdf", "application/pdf", new byte[16 * 1024 * 1024])))
                .andExpect(status().isPayloadTooLarge()).andExpect(jsonPath("$.data.errorCode").value("FILE_TOO_LARGE"));
    }

    @Test
    void moreThanFiftyFilesAreRejected() throws Exception {
        MockMultipartFile[] many = new MockMultipartFile[51];
        for (int i = 0; i < many.length; i++) many[i] = pdf("f" + i + ".pdf");
        mvc.perform(job("compress-pdf", "{}", ip(), many)).andExpect(status().isBadRequest()).andExpect(jsonPath("$.data.errorCode").value("WRONG_FILE_COUNT"));
    }
}
