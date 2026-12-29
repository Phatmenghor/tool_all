package com.shadowtools.features.testing;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.multipart;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;

import com.fasterxml.jackson.databind.JsonNode;
import com.shadowtools.support.AbstractApiTest;
import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.concurrent.CompletableFuture;
import org.junit.jupiter.api.Test;
import org.springframework.http.MediaType;
import org.springframework.mock.web.MockHttpServletResponse;
import org.springframework.mock.web.MockMultipartFile;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder;

/** The tool database is shared by all API tests, so every test works on tools of its own. */
class ToolTestingApiTest extends AbstractApiTest {

    private static final String API = "/api/v1/admin/tool-testing";
    private static final Path VERIFICATION = directory();

    private static Path directory() {
        try {
            Path root = Files.createTempDirectory("tool-testing");
            Files.createDirectories(root.resolve("control"));
            return root;
        } catch (IOException e) {
            throw new IllegalStateException(e);
        }
    }

    @DynamicPropertySource
    static void verification(DynamicPropertyRegistry registry) {
        registry.add("app.verification.dir", VERIFICATION::toString);
    }

    private record Tool(UUID id, String slug) {}

    private Tool tool(int index) {
        return jdbc.queryForObject(
                "select id, slug from tool_definitions where is_deleted = false order by slug limit 1 offset ?",
                (rs, n) -> new Tool(rs.getObject(1, UUID.class), rs.getString(2)), index);
    }

    private MockHttpServletResponse send(MockHttpServletRequestBuilder request, Object body) throws Exception {
        if (body != null) request.contentType(MediaType.APPLICATION_JSON).content(json.writeValueAsString(body));
        return mvc.perform(request.header("Authorization", "Bearer " + adminToken)).andReturn().getResponse();
    }

    private JsonNode ok(MockHttpServletRequestBuilder request, Object body) throws Exception {
        MockHttpServletResponse r = send(request, body);
        assertThat(r.getStatus()).as(r.getContentAsString()).isEqualTo(200);
        return json.readTree(r.getContentAsString(StandardCharsets.UTF_8)).path("data");
    }

    private JsonNode detail(Tool t) throws Exception {
        return ok(get(API + "/" + t.id()), null);
    }

    private Map<String, Object> review(Tool t, String status) throws Exception {
        Map<String, Object> body = new LinkedHashMap<>();
        body.put("version", detail(t).path("version").asLong());
        body.put("status", status);
        return body;
    }

    private Map<String, Object> passing(Tool t) throws Exception {
        Map<String, Object> body = review(t, "PASSED");
        Map<String, String> items = new LinkedHashMap<>();
        detail(t).path("applicable").forEach(k -> items.put(k.asText(), "PASSED"));
        body.put("checklist", items);
        body.put("confirmedPersonally", true);
        return body;
    }

    private int putStatus(Tool t, Object body) throws Exception {
        return send(put(API + "/" + t.id() + "/manual"), body).getStatus();
    }

    private void evidence(Tool t, String status, String testedAt, String logic, String ui) throws IOException {
        String at = testedAt == null ? "null" : "\"" + testedAt + "\"";
        Files.writeString(VERIFICATION.resolve("control/test-evidence.json"), """
                {"generatedAt":"2026-01-02T00:00:00Z","gitCommit":null,"tools":[
                 {"slug":"%s","status":"%s","source":"unit","note":"engine checks","testedAt":%s,
                  "gitCommit":null,"fingerprints":{"logic":"%s","ui":"%s","khmer":"k1"}},
                 {"slug":"no-such-tool","status":"PASSED","testedAt":null}]}
                """.formatted(t.slug(), status, at, logic, ui));
    }

    @Test
    void onlyAdministratorsGetIn() throws Exception {
        mvc.perform(post(API + "/all").contentType(MediaType.APPLICATION_JSON).content("{}"))
                .andExpect(r -> assertThat(r.getResponse().getStatus()).isEqualTo(401));
        String customer = newUser().get("token");
        for (MockHttpServletRequestBuilder request : List.of(post(API + "/all"), post(API + "/export"),
                post(API + "/import"), get(API + "/" + tool(0).id()))) {
            mvc.perform(request.contentType(MediaType.APPLICATION_JSON).content("{}")
                            .header("Authorization", "Bearer " + customer))
                    .andExpect(r -> assertThat(r.getResponse().getStatus()).isEqualTo(403));
        }
    }

    @Test
    void newToolsAreListedAsNotTestedAndPagedOnTheServer() throws Exception {
        Tool t = tool(1);
        jdbc.update("delete from tool_test_states where tool_id = ?", t.id());
        JsonNode page = ok(post(API + "/all"), Map.of("search", t.slug(), "pageSize", 100, "sortBy", "name"));
        JsonNode row = null;
        for (JsonNode r : page.path("content")) if (r.path("slug").asText().equals(t.slug())) row = r;
        assertThat(row).isNotNull();
        assertThat(row.path("manualStatus").asText()).isEqualTo("NOT_TESTED");
        assertThat(row.path("automatedStatus").asText()).isEqualTo("NOT_TESTED");

        long tools = jdbc.queryForObject("select count(*) from tool_definitions where is_deleted = false", Long.class);
        JsonNode first = ok(post(API + "/all"), Map.of("pageSize", 5, "sortBy", "lastTestedAt"));
        assertThat(first.path("content")).hasSize(5);
        assertThat(first.path("totalElements").asLong()).isEqualTo(tools);
        assertThat(ok(post(API + "/stats"), Map.of()).path("total").asLong()).isEqualTo(tools);
        JsonNode stats = ok(post(API + "/stats"), Map.of());
        assertThat(stats.path("manualPending").asLong()).isEqualTo(ok(post(API + "/all"),
                Map.of("manualStatus", "NOT_TESTED")).path("totalElements").asLong());
        assertThat(stats.path("remaining").asLong()).isEqualTo(ok(post(API + "/all"),
                Map.of("quickFilter", "NEED_MY_REVIEW")).path("totalElements").asLong());
        for (String sort : List.of("categoryName", "severity", "priority", "updatedAt", "createdAt")) {
            ok(post(API + "/all"), Map.of("sortBy", sort, "sortDirection", "ASC", "pageSize", 2));
        }
        for (String quick : List.of("ALL", "NEED_MY_REVIEW", "PASSED", "FAILED", "PARTIAL", "NEVER_TESTED",
                "RETEST_REQUIRED", "BLOCKED", "FULLY_VERIFIED", "AUTO_PASSED_MANUAL_PENDING",
                "AUTO_PASSED_MANUAL_FAILED", "RECENTLY_UPDATED")) {
            ok(post(API + "/all"), Map.of("quickFilter", quick, "pageSize", 2, "hasRemarks", false));
        }
        String category = jdbc.queryForObject("select c.slug from tool_categories c join tool_definitions t "
                + "on t.category_id = c.id where t.id = ?", String.class, t.id());
        long inCategory = ok(post(API + "/all"), Map.of("categorySlug", category)).path("totalElements").asLong();
        assertThat(inCategory).isPositive().isLessThan(tools);
        assertThat(ok(post(API + "/all"), Map.of("testedFrom", "2000-01-01", "testedTo", "2000-01-02"))
                .path("totalElements").asLong()).isZero();
        assertThat(send(post(API + "/all"), Map.of("sortBy", "createdBy")).getStatus()).isEqualTo(400);
        assertThat(send(post(API + "/all"), Map.of("pageSize", 1000)).getStatus()).isEqualTo(400);
    }

    @Test
    void reviewsAreValidatedVersionedAndKeptInHistory() throws Exception {
        Tool t = tool(2);
        assertThat(putStatus(t, review(t, "FAILED"))).isEqualTo(400);
        Map<String, Object> unconfirmed = passing(t);
        unconfirmed.put("confirmedPersonally", false);
        assertThat(putStatus(t, unconfirmed)).isEqualTo(400);
        Map<String, Object> incomplete = review(t, "PASSED");
        incomplete.put("confirmedPersonally", true);
        assertThat(putStatus(t, incomplete)).isEqualTo(400);
        Map<String, Object> unknown = review(t, "PARTIAL");
        unknown.put("checklist", Map.of("fn.teleport", "PASSED"));
        assertThat(putStatus(t, unknown)).isEqualTo(400);
        assertThat(ok(get(API + "/" + t.id() + "/history"), null)).isEmpty();

        Map<String, Object> failed = review(t, "FAILED");
        failed.put("remarks", "Output is wrong, token=abc123secret");
        failed.put("issueType", "INCORRECT_OUTPUT");
        failed.put("severity", "HIGH");
        JsonNode row = ok(put(API + "/" + t.id() + "/manual"), failed);
        assertThat(row.path("overallStatus").asText()).isEqualTo("FAILED");
        assertThat(row.path("testedBy").asText()).isEqualTo(ADMIN_EMAIL);
        assertThat(row.path("remarks").asText()).doesNotContain("abc123secret");
        assertThat(putStatus(t, failed)).as("stale version").isEqualTo(409);

        // Marking for retest does not hide the failure.
        JsonNode retest = ok(put(API + "/" + t.id() + "/manual"), review(t, "RETEST_REQUIRED"));
        assertThat(retest.path("manualStatus").asText()).isEqualTo("FAILED");
        assertThat(retest.path("overallStatus").asText()).isEqualTo("FAILED");
        assertThat(retest.path("retestRequired").asBoolean()).isTrue();

        JsonNode passed = ok(put(API + "/" + t.id() + "/manual"), passing(t));
        assertThat(passed.path("manualStatus").asText()).isEqualTo("PASSED");
        assertThat(passed.path("retestRequired").asBoolean()).isFalse();
        assertThat(passed.path("issueType").isNull()).isTrue();
        assertThat(passed.path("overallStatus").asText()).isEqualTo("PENDING");

        JsonNode history = ok(get(API + "/" + t.id() + "/history"), null);
        assertThat(history).hasSize(3);
        assertThat(history.get(2).path("previousStatus").asText()).isEqualTo("NOT_TESTED");
        assertThat(history.get(2).path("severity").asText()).isEqualTo("HIGH");
    }

    @Test
    void twoAdministratorsCannotOverwriteEachOther() throws Exception {
        Tool t = tool(3);
        Map<String, Object> body = review(t, "PARTIAL");
        List<CompletableFuture<Integer>> calls = new ArrayList<>();
        for (int i = 0; i < 2; i++) {
            calls.add(CompletableFuture.supplyAsync(() -> {
                try {
                    return putStatus(t, body);
                } catch (Exception e) {
                    throw new IllegalStateException(e);
                }
            }));
        }
        assertThat(calls.stream().map(CompletableFuture::join).toList()).containsExactlyInAnyOrder(200, 409);
        assertThat(ok(get(API + "/" + t.id() + "/history"), null)).hasSize(1);
    }

    @Test
    void importIsIdempotentAndFlagsRetestsWithoutTouchingTheManualResult() throws Exception {
        Tool t = tool(4);
        evidence(t, "PASSED", null, "a", "u1");
        JsonNode first = ok(post(API + "/import"), null);
        assertThat(first.path("imported").asInt()).isEqualTo(1);
        assertThat(first.path("unknownSlugs").get(0).asText()).isEqualTo("no-such-tool");
        assertThat(detail(t).path("overallStatus").asText()).isEqualTo("MANUAL_PENDING");
        assertThat(detail(t).path("manualStatus").asText()).isEqualTo("NOT_TESTED");

        JsonNode again = ok(post(API + "/import"), null);
        assertThat(again.path("imported").asInt()).isZero();
        assertThat(again.path("unchanged").asInt()).isEqualTo(1);
        assertThat(ok(get(API + "/" + t.id() + "/history"), null)).hasSize(1);

        // A shared UI change alone leaves an automated pass valid.
        evidence(t, "PASSED", null, "a", "u2");
        assertThat(ok(post(API + "/import"), null).path("retestFlagged").asInt()).isZero();
        assertThat(detail(t).path("overallStatus").asText()).isEqualTo("MANUAL_PENDING");

        JsonNode passed = ok(put(API + "/" + t.id() + "/manual"), passing(t));
        assertThat(passed.path("overallStatus").asText()).isEqualTo("FULLY_VERIFIED");

        // But it does ask for the manual review again.
        evidence(t, "PASSED", null, "a", "u3");
        assertThat(ok(post(API + "/import"), null).path("retestFlagged").asInt()).isEqualTo(1);
        JsonNode after = detail(t);
        assertThat(after.path("manualStatus").asText()).isEqualTo("PASSED");
        assertThat(after.path("automatedStatus").asText()).isEqualTo("PASSED");
        assertThat(after.path("overallStatus").asText()).isEqualTo("RETEST_REQUIRED");
        assertThat(after.path("retestReason").asText()).contains("shared UI changed").doesNotContain("logic");
        assertThat(ok(post(API + "/import"), null).path("retestFlagged").asInt()).isZero();

        ok(put(API + "/" + t.id() + "/manual"), passing(t));
        evidence(t, "PASSED", "2026-01-02T10:00:00Z", "b", "u3");
        assertThat(ok(post(API + "/import"), null).path("retestFlagged").asInt()).isEqualTo(1);
        assertThat(detail(t).path("retestReason").asText()).contains("logic changed");

        evidence(t, "FAILED", "2026-01-03T10:00:00Z", "b", "u3");
        ok(post(API + "/import"), null);
        assertThat(detail(t).path("overallStatus").asText()).isEqualTo("FAILED");
        assertThat(detail(t).path("manualStatus").asText()).isEqualTo("PASSED");
        assertThat(detail(t).path("automatedEvidence").path("status").asText()).isEqualTo("FAILED");
    }

    @Test
    void anAutomatedFailureSurvivesAnythingButALaterRun() throws Exception {
        Tool t = tool(7);
        evidence(t, "FAILED", "2026-01-05T10:00:00Z", "a", "u1");
        ok(post(API + "/import"), null);
        ok(put(API + "/" + t.id() + "/manual"), passing(t));
        for (String at : new String[] {"2026-01-05T10:00:00Z", null, "2026-01-04T10:00:00Z"}) {
            evidence(t, "PASSED", at, "a", "u1");
            assertThat(ok(post(API + "/import"), null).path("imported").asInt()).isZero();
            assertThat(detail(t).path("overallStatus").asText()).isEqualTo("FAILED");
        }
        evidence(t, "PASSED", "2026-01-06T10:00:00Z", "a", "u1");
        ok(post(API + "/import"), null);
        assertThat(detail(t).path("overallStatus").asText()).isEqualTo("FULLY_VERIFIED");
    }

    @Test
    void manualApprovalAndAdminRetestDoNotAnswerForStaleAutomation() throws Exception {
        Tool t = tool(8);
        evidence(t, "PASSED", "2026-01-01T10:00:00Z", "a", "u1");
        ok(post(API + "/import"), null);
        ok(post(API + "/bulk"), Map.of("toolIds", List.of(t.id()), "action", "RETEST", "reason", "please recheck"));
        evidence(t, "PASSED", "2026-01-01T10:00:00Z", "b", "u1");
        assertThat(ok(post(API + "/import"), null).path("retestFlagged").asInt()).isEqualTo(1);
        assertThat(detail(t).path("retestReason").asText()).contains("please recheck", "logic changed");

        Map<String, Object> approval = passing(t);
        approval.put("retestRequired", false);
        JsonNode row = ok(put(API + "/" + t.id() + "/manual"), approval);
        assertThat(row.path("overallStatus").asText()).isEqualTo("RETEST_REQUIRED");
        assertThat(row.path("retestReason").asText()).contains("logic changed").doesNotContain("please recheck");
        JsonNode mine = ok(post(API + "/all"), Map.of("search", t.slug(), "quickFilter", "NEED_MY_REVIEW"));
        for (JsonNode r : mine.path("content")) assertThat(r.path("slug").asText()).isNotEqualTo(t.slug());

        evidence(t, "PASSED", "2026-01-02T10:00:00Z", "b", "u1");
        ok(post(API + "/import"), null);
        assertThat(detail(t).path("overallStatus").asText()).isEqualTo("FULLY_VERIFIED");
    }

    @Test
    void anIncompleteLaterReviewKeepsTheFailure() throws Exception {
        Tool t = tool(9);
        Map<String, Object> failed = review(t, "FAILED");
        failed.put("remarks", "broken output");
        ok(put(API + "/" + t.id() + "/manual"), failed);
        for (String status : List.of("PARTIAL", "BLOCKED", "NOT_APPLICABLE", "IN_PROGRESS", "NOT_TESTED")) {
            Map<String, Object> later = review(t, status);
            later.put("remarks", "looked again");
            JsonNode row = ok(put(API + "/" + t.id() + "/manual"), later);
            assertThat(row.path("manualStatus").asText()).isEqualTo("FAILED");
            assertThat(row.path("overallStatus").asText()).isEqualTo("FAILED");
        }

        Tool item = tool(10);
        Map<String, Object> partial = review(item, "PARTIAL");
        partial.put("checklist", Map.of("fn.output", "FAILED"));
        assertThat(ok(put(API + "/" + item.id() + "/manual"), partial).path("overallStatus").asText())
                .isEqualTo("FAILED");
        Map<String, Object> draft = review(item, "PARTIAL");
        draft.put("draft", true);
        draft.put("checklist", Map.of("fn.output", "NOT_TESTED"));
        assertThat(ok(put(API + "/" + item.id() + "/manual"), draft).path("overallStatus").asText())
                .isEqualTo("FAILED");
    }

    @Test
    void historyKeepsWhenAndWhatWasTested() throws Exception {
        Tool t = tool(11);
        evidence(t, "PASSED", "2026-01-01T10:00:00Z", "a", "u1");
        ok(post(API + "/import"), null);
        evidence(t, "PASSED", "2026-01-02T10:00:00Z", "a", "u1");
        ok(post(API + "/import"), null);
        JsonNode history = ok(get(API + "/" + t.id() + "/history"), null);
        assertThat(history).hasSize(2);
        assertThat(history.get(1).path("at").asText()).isEqualTo("2026-01-01T10:00:00Z");
        assertThat(history.get(1).path("toolVersion").asText()).isNotBlank();
    }

    @Test
    void anAutomatedRetestRequestCountsAsRetestEverywhere() throws Exception {
        Tool t = tool(12);
        evidence(t, "RETEST_REQUIRED", "2026-01-01T10:00:00Z", "a", "u1");
        ok(post(API + "/import"), null);
        JsonNode row = detail(t);
        assertThat(row.path("retestRequired").asBoolean()).isTrue();
        assertThat(row.path("retestReason").asText()).contains("rerun");
        assertThat(row.path("overallStatus").asText()).isEqualTo("RETEST_REQUIRED");
        assertThat(ok(post(API + "/stats"), Map.of("search", t.slug())).path("retestRequired").asLong())
                .isPositive();
    }

    @Test
    void bulkActionsExportAndAttachment() throws Exception {
        Tool a = tool(5);
        Tool b = tool(6);
        List<UUID> ids = List.of(a.id(), b.id(), UUID.randomUUID());
        JsonNode retest = ok(post(API + "/bulk"), Map.of("toolIds", ids, "action", "RETEST", "reason", "=1+1"));
        assertThat(retest.path("processed").asInt()).isEqualTo(2);
        assertThat(retest.path("skipped").asInt()).isEqualTo(1);
        ok(post(API + "/bulk"), Map.of("toolIds", ids, "action", "ASSIGN_REVIEW"));
        ok(post(API + "/bulk"), Map.of("toolIds", ids, "action", "SET_PRIORITY", "priority", "CRITICAL"));
        ok(post(API + "/bulk"), Map.of("toolIds", ids, "action", "RUN_AUTOMATED"));
        assertThat(Files.readString(VERIFICATION.resolve("control/test-queue.jsonl")))
                .contains("{\"slug\":\"" + a.slug() + "\"}");
        assertThat(send(post(API + "/bulk"), Map.of("toolIds", ids, "action", "APPROVE")).getStatus())
                .isEqualTo(400);
        assertThat(detail(a).path("priority").asText()).isEqualTo("CRITICAL");
        assertThat(detail(a).path("manualStatus").asText()).isEqualTo("IN_PROGRESS");

        MockHttpServletResponse csv = send(post(API + "/export"), Map.of("toolIds", ids));
        assertThat(csv.getStatus()).isEqualTo(200);
        assertThat(csv.getContentAsString(StandardCharsets.UTF_8))
                .contains(a.slug(), b.slug(), "fn.load", "\"'=1+1\"")
                .hasLineCount(3);
        assertThat(ok(post(API + "/stats"), Map.of("toolIds", ids)).path("total").asInt()).isEqualTo(2);
        assertThat(ok(post(API + "/all"), Map.of("quickFilter", "RECENTLY_UPDATED", "search", a.slug()))
                .path("totalElements").asLong()).isPositive();

        byte[] png = {(byte) 0x89, 'P', 'N', 'G', 13, 10, 26, 10, 0, 0, 0, 0, 1};
        String url = API + "/" + a.id() + "/attachment";
        assertThat(send(multipart(url).file(new MockMultipartFile("file", "a.png", "image/png", png)), null)
                .getStatus()).isEqualTo(200);
        assertThat(send(get(url), null).getContentAsByteArray()).isEqualTo(png);
        assertThat(detail(a).path("hasAttachment").asBoolean()).isTrue();
        assertThat(send(multipart(url).file(new MockMultipartFile(
                "file", "a.png", "image/png", "<svg onload=x></svg>".getBytes())), null).getStatus()).isEqualTo(415);
    }

    @Test
    void theTesterFilterTreatsUnderscoreAndPercentAsText() throws Exception {
        Tool t = tool(13);
        detail(t);
        jdbc.update("update tool_test_states set tested_by = 'qa_lead@example.test' where tool_id = ?", t.id());
        assertThat(ok(post(API + "/all"), Map.of("testedBy", "QA_Lead")).path("totalElements").asLong())
                .isEqualTo(1);
        for (String other : List.of("qa%lead", "%", "qa\\lead")) {
            assertThat(ok(post(API + "/all"), Map.of("testedBy", other)).path("totalElements").asLong()).isZero();
        }
    }
}
