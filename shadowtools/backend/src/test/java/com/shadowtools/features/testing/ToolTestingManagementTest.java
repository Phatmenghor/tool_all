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
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneId;
import java.util.ArrayList;
import java.util.HashSet;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.springframework.http.MediaType;
import org.springframework.mock.web.MockHttpServletResponse;
import org.springframework.mock.web.MockMultipartFile;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder;

/**
 * Management flows end to end. The database is shared by all API tests, so writes use tools of their own and every
 * count is compared with an independent SQL query over whatever the database holds.
 */
class ToolTestingManagementTest extends AbstractApiTest {

    private static final String API = "/api/v1/admin/tool-testing";
    private static final Path VERIFICATION = directory();
    private static final List<String> STATUSES = List.of("NOT_TESTED", "IN_PROGRESS", "PASSED", "FAILED", "PARTIAL",
            "BLOCKED", "RETEST_REQUIRED", "NOT_APPLICABLE");
    private static final String LIVE = "from tool_test_states s join tool_definitions t on t.id = s.tool_id "
            + "where t.is_deleted = false";
    private static final String NEEDS_REVIEW = "(s.manual_status in ('NOT_TESTED','IN_PROGRESS','RETEST_REQUIRED') "
            + "or s.retest_admin_reason is not null or s.retest_manual_reason is not null)";

    private static Path directory() {
        try {
            Path root = Files.createTempDirectory("tool-testing-management");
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
        return mvc.perform(admin(request)).andReturn().getResponse();
    }

    private JsonNode ok(MockHttpServletRequestBuilder request, Object body) throws Exception {
        MockHttpServletResponse r = send(request, body);
        assertThat(r.getStatus()).as(r.getContentAsString()).isEqualTo(200);
        return json.readTree(r.getContentAsString(StandardCharsets.UTF_8)).path("data");
    }

    private JsonNode detail(Tool t) throws Exception {
        return ok(get(API + "/" + t.id()), null);
    }

    private JsonNode history(Tool t) throws Exception {
        return ok(get(API + "/" + t.id() + "/history"), null);
    }

    private JsonNode save(Tool t, String status, Map<String, Object> extra) throws Exception {
        JsonNode current = detail(t);
        Map<String, Object> body = new LinkedHashMap<>();
        body.put("version", current.path("version").asLong());
        body.put("status", status);
        if (status.equals("PASSED")) {
            Map<String, String> items = new LinkedHashMap<>();
            current.path("applicable").forEach(k -> items.put(k.asText(), "PASSED"));
            body.put("checklist", items);
            body.put("confirmedPersonally", true);
        }
        if (List.of("FAILED", "BLOCKED", "NOT_APPLICABLE").contains(status)) body.put("remarks", "because reasons");
        body.putAll(extra);
        return ok(put(API + "/" + t.id() + "/manual"), body);
    }

    private long listed(Map<String, ?> filter) throws Exception {
        return ok(post(API + "/all"), filter).path("totalElements").asLong();
    }

    private long sql(String condition, Object... args) {
        return jdbc.queryForObject("select count(*) " + LIVE + (condition == null ? "" : " and (" + condition + ")"),
                Long.class, args);
    }

    /** Puts tools into many different states, so no filter below is trivially empty. */
    private void mixedStates() throws Exception {
        if (sql("s.tested_by is not null and s.remarks = 'mixed states marker'") > 0) return;
        String[] manual = {"IN_PROGRESS", "PASSED", "FAILED", "PARTIAL", "BLOCKED", "RETEST_REQUIRED", "NOT_APPLICABLE"};
        for (int i = 0; i < manual.length; i++) save(tool(100 + i), manual[i], Map.of());
        String[] automated = {"PASSED", "PASSED", "FAILED", "PARTIAL", "BLOCKED", "RETEST_REQUIRED", "IN_PROGRESS"};
        int[] offsets = {101, 102, 110, 111, 112, 113, 114};
        List<String> entries = new ArrayList<>();
        for (int i = 0; i < automated.length; i++) {
            entries.add("{\"slug\":\"%s\",\"status\":\"%s\",\"testedAt\":\"2026-02-0%dT00:00:00Z\"}"
                    .formatted(tool(offsets[i]).slug(), automated[i], i + 1));
        }
        evidence(entries);
        ok(post(API + "/import"), null);
        save(tool(115), "FAILED", Map.of("issueType", "UI_UX", "severity", "LOW", "remarks", "mixed states marker"));
    }

    private void evidence(List<String> entries) throws IOException {
        Files.writeString(VERIFICATION.resolve("control/test-evidence.json"),
                "{\"tools\":[" + String.join(",", entries) + "]}");
    }

    @Test
    void everyEndpointRefusesAnonymousAndCustomersAndAcceptsTheAdministrator() throws Exception {
        Tool t = tool(120);
        String url = API + "/" + t.id();
        List<java.util.function.Supplier<MockHttpServletRequestBuilder>> endpoints = List.of(
                () -> post(API + "/all"), () -> post(API + "/stats"), () -> get(url), () -> get(url + "/history"),
                () -> put(url + "/manual"), () -> multipart(url + "/attachment").file(new MockMultipartFile(
                        "file", "a.png", "image/png", new byte[] {(byte) 0x89, 'P', 'N', 'G', 13, 10, 26, 10, 0, 0, 0, 0})),
                () -> get(url + "/attachment"), () -> post(API + "/bulk"), () -> post(API + "/import"),
                () -> post(API + "/export"));
        String customer = newUser().get("token");
        long entries = jdbc.queryForObject("select count(*) from tool_test_history", Long.class);
        for (var endpoint : endpoints) {
            for (String token : new String[] {null, "not-a-token", customer}) {
                MockHttpServletRequestBuilder request = endpoint.get();
                if (!(request instanceof org.springframework.test.web.servlet.request.MockMultipartHttpServletRequestBuilder)) {
                    request.contentType(MediaType.APPLICATION_JSON).content("{}");
                }
                if (token != null) bearer(request, token);
                MockHttpServletResponse r = mvc.perform(request).andReturn().getResponse();
                assertThat(r.getStatus()).as(token).isEqualTo(token != null && token.equals(customer) ? 403 : 401);
            }
            MockHttpServletRequestBuilder mine = endpoint.get();
            if (!(mine instanceof org.springframework.test.web.servlet.request.MockMultipartHttpServletRequestBuilder)) {
                mine.contentType(MediaType.APPLICATION_JSON).content("{}");
            }
            assertThat(mvc.perform(admin(mine)).andReturn().getResponse().getStatus()).isNotIn(401, 403, 500);
        }
        assertThat(jdbc.queryForObject("select count(*) from tool_test_history", Long.class)).isEqualTo(entries);
    }

    @Test
    void everyManualStatusIsSavedDerivedAndRecorded() throws Exception {
        Map<String, String> overall = Map.of("NOT_TESTED", "PENDING", "IN_PROGRESS", "PENDING", "PASSED", "PENDING",
                "FAILED", "FAILED", "PARTIAL", "PARTIAL", "BLOCKED", "BLOCKED",
                "RETEST_REQUIRED", "RETEST_REQUIRED", "NOT_APPLICABLE", "PENDING");
        int offset = 130;
        for (String status : STATUSES) {
            Tool t = tool(offset++);
            int before = history(t).size();
            JsonNode row = save(t, status, Map.of());
            assertThat(row.path("manualStatus").asText()).as(status).isEqualTo(status);
            assertThat(row.path("overallStatus").asText()).as(status).isEqualTo(overall.get(status));
            assertThat(row.path("testedBy").asText(null)).as(status)
                    .isEqualTo(status.equals("NOT_TESTED") ? null : ADMIN_EMAIL);
            assertThat(jdbc.queryForObject("select manual_status || '/' || overall_status from tool_test_states "
                    + "where tool_id = ?", String.class, t.id())).isEqualTo(status + "/" + overall.get(status));
            JsonNode entries = history(t);
            assertThat(entries).hasSize(before + 1);
            assertThat(entries.get(0).path("source").asText()).isEqualTo("MANUAL");
            assertThat(entries.get(0).path("newStatus").asText()).isEqualTo(status);
        }
    }

    @Test
    void everyCounterFilterAndQuickFilterAgreesWithTheDatabase() throws Exception {
        mixedStates();
        long total = listed(Map.of());
        assertThat(total).isEqualTo(sql(null));

        // status filters: each value against SQL, and the values partition the whole set
        for (String[] field : new String[][] {{"automatedStatus", "automated_status"}, {"manualStatus", "manual_status"}}) {
            long sum = 0;
            for (String status : STATUSES) {
                long n = listed(Map.of(field[0], status));
                assertThat(n).as(field[0] + " " + status).isEqualTo(sql("s." + field[1] + " = ?", status));
                sum += n;
            }
            assertThat(sum).isEqualTo(total);
        }
        long sum = 0;
        for (String status : List.of("FULLY_VERIFIED", "MANUAL_PENDING", "FAILED", "PARTIAL", "PENDING",
                "RETEST_REQUIRED", "BLOCKED")) {
            long n = listed(Map.of("overallStatus", status));
            assertThat(n).as(status).isEqualTo(sql("s.overall_status = ?", status));
            sum += n;
        }
        assertThat(sum).isEqualTo(total);

        String unresolved = "s.overall_status in ('FAILED','BLOCKED','PARTIAL','RETEST_REQUIRED')";
        for (boolean yes : new boolean[] {true, false}) {
            assertThat(listed(Map.of("retestRequired", yes))).isEqualTo(sql("s.retest_required = ?", yes));
            assertThat(listed(Map.of("hasRemarks", yes)))
                    .isEqualTo(sql(yes ? "s.remarks is not null" : "s.remarks is null"));
            assertThat(listed(Map.of("hasUnresolved", yes))).isEqualTo(sql(yes ? unresolved : "not " + unresolved));
        }
        assertThat(listed(Map.of("issueType", "UI_UX"))).isEqualTo(sql("s.issue_type = 'UI_UX'")).isPositive();
        assertThat(listed(Map.of("severity", "LOW"))).isEqualTo(sql("s.severity = 'LOW'")).isPositive();
        assertThat(listed(Map.of("testedBy", "PHATMENGHOR"))).isEqualTo(sql("s.tested_by = ?", ADMIN_EMAIL)).isPositive();
        String strategy = jdbc.queryForObject("select strategy from tool_definitions where id = ?", String.class, tool(100).id());
        assertThat(listed(Map.of("strategy", strategy))).isEqualTo(sql("t.strategy = ?", strategy));
        assertThat(listed(Map.of("toolStatus", "TESTED"))).isEqualTo(sql("t.status = 'TESTED'"));
        Map<String, Object> category = jdbc.queryForMap("select c.slug, s.slug as sub from tool_definitions t "
                + "join tool_categories c on c.id = t.category_id join tool_categories s on s.id = t.subcategory_id "
                + "where t.id = ?", tool(100).id());
        long inCategory = listed(Map.of("categorySlug", category.get("slug")));
        long inSub = listed(Map.of("categorySlug", category.get("slug"), "subcategorySlug", category.get("sub")));
        assertThat(inSub).isPositive().isLessThanOrEqualTo(inCategory);
        assertThat(inCategory).isLessThan(total);

        // dates are whole days in Phnom Penh, both ends included
        ZoneId zone = ZoneId.of("Asia/Phnom_Penh");
        String today = LocalDate.now(zone).toString();
        assertThat(listed(Map.of("testedFrom", today, "testedTo", today)))
                .isEqualTo(sql("s.last_tested_at >= ? and s.last_tested_at < ?",
                        java.sql.Timestamp.from(LocalDate.now(zone).atStartOfDay(zone).toInstant()),
                        java.sql.Timestamp.from(LocalDate.now(zone).plusDays(1).atStartOfDay(zone).toInstant())))
                .isPositive();
        assertThat(listed(Map.of("testedFrom", "2026-02-01", "testedTo", "2026-02-07"))).isEqualTo(sql(
                "s.last_tested_at >= ? and s.last_tested_at < ?",
                java.sql.Timestamp.from(Instant.parse("2026-01-31T17:00:00Z")),
                java.sql.Timestamp.from(Instant.parse("2026-02-07T17:00:00Z"))));

        Map<String, String> quick = new LinkedHashMap<>();
        quick.put("ALL", null);
        quick.put("NEED_MY_REVIEW", NEEDS_REVIEW);
        quick.put("PASSED", "s.manual_status = 'PASSED'");
        quick.put("FAILED", "s.overall_status = 'FAILED'");
        quick.put("PARTIAL", "s.manual_status = 'PARTIAL' or s.overall_status = 'PARTIAL'");
        quick.put("NEVER_TESTED", "s.automated_status = 'NOT_TESTED' and s.manual_status = 'NOT_TESTED'");
        quick.put("RETEST_REQUIRED", "s.retest_required = true or s.manual_status = 'RETEST_REQUIRED' "
                + "or s.automated_status = 'RETEST_REQUIRED'");
        quick.put("BLOCKED", "s.overall_status = 'BLOCKED'");
        quick.put("FULLY_VERIFIED", "s.overall_status = 'FULLY_VERIFIED'");
        quick.put("AUTO_PASSED_MANUAL_PENDING", "s.automated_status = 'PASSED' and s.manual_status in "
                + "('NOT_TESTED','IN_PROGRESS','RETEST_REQUIRED')");
        quick.put("AUTO_PASSED_MANUAL_FAILED", "s.automated_status = 'PASSED' and s.manual_status = 'FAILED'");
        quick.put("RECENTLY_UPDATED", "exists (select 1 from tool_test_history h where h.tool_id = s.tool_id "
                + "and h.source <> 'AUTOMATED')");
        for (var e : quick.entrySet()) {
            assertThat(listed(Map.of("quickFilter", e.getKey()))).as(e.getKey()).isEqualTo(sql(e.getValue()));
        }

        // every counter equals the list under the filter a click on it sets, alone and inside a category
        Map<String, Map<String, String>> counters = new LinkedHashMap<>();
        counters.put("total", Map.of("quickFilter", "ALL"));
        counters.put("automatedPassed", Map.of("automatedStatus", "PASSED"));
        counters.put("automatedFailed", Map.of("automatedStatus", "FAILED"));
        counters.put("manualPassed", Map.of("manualStatus", "PASSED"));
        counters.put("manualFailed", Map.of("manualStatus", "FAILED"));
        counters.put("manualPending", Map.of("manualStatus", "NOT_TESTED"));
        counters.put("inProgress", Map.of("manualStatus", "IN_PROGRESS"));
        counters.put("retestRequired", Map.of("quickFilter", "RETEST_REQUIRED"));
        counters.put("blocked", Map.of("quickFilter", "BLOCKED"));
        counters.put("fullyVerified", Map.of("quickFilter", "FULLY_VERIFIED"));
        counters.put("remaining", Map.of("quickFilter", "NEED_MY_REVIEW"));
        for (Map<String, Object> scope : List.<Map<String, Object>>of(Map.of(), Map.of("categorySlug", category.get("slug")))) {
            JsonNode stats = ok(post(API + "/stats"), scope);
            for (var e : counters.entrySet()) {
                Map<String, Object> filter = new LinkedHashMap<>(scope);
                filter.putAll(e.getValue());
                assertThat(stats.path(e.getKey()).asLong()).as(e.getKey() + " " + scope).isEqualTo(listed(filter));
            }
        }
    }

    @Test
    void pagingAFilteredListVisitsEveryToolOnce() throws Exception {
        mixedStates();
        for (String direction : List.of("ASC", "DESC")) {
            Set<String> seen = new HashSet<>();
            List<String> names = new ArrayList<>();
            JsonNode page;
            int pageNo = 1;
            do {
                page = ok(post(API + "/all"), Map.of("hasRemarks", true, "sortBy", "name",
                        "sortDirection", direction, "pageNo", pageNo, "pageSize", 2));
                page.path("content").forEach(r -> {
                    assertThat(seen.add(r.path("slug").asText())).isTrue();
                    names.add(r.path("name").asText());
                });
            } while (pageNo++ < page.path("totalPages").asInt());
            assertThat((long) seen.size()).isEqualTo(sql("s.remarks is not null")).isGreaterThan(2);
            List<String> ordered = jdbc.queryForList("select t.name " + LIVE + " and s.remarks is not null order by t.name "
                    + direction, String.class);
            assertThat(names).containsExactlyElementsOf(ordered);
        }
    }

    @Test
    void retestsAreRequestedKeptAndAnswered() throws Exception {
        Tool t = tool(150);
        save(t, "PASSED", Map.of());
        ok(post(API + "/bulk"), Map.of("toolIds", List.of(t.id()), "action", "RETEST", "reason", "new release"));
        JsonNode row = detail(t);
        assertThat(row.path("retestRequired").asBoolean()).isTrue();
        assertThat(row.path("retestReason").asText()).isEqualTo("new release");
        assertThat(row.path("manualStatus").asText()).isEqualTo("PASSED");
        assertThat(row.path("overallStatus").asText()).isEqualTo("RETEST_REQUIRED");
        assertThat(history(t).get(0).path("source").asText()).isEqualTo("SYSTEM");
        assertThat(history(t).get(0).path("retestReason").asText()).isEqualTo("new release");
        for (String quick : List.of("RETEST_REQUIRED", "NEED_MY_REVIEW")) {
            assertThat(listed(Map.of("quickFilter", quick, "search", t.slug()))).as(quick).isPositive();
        }

        // looking at it without a result keeps the request; a result answers it
        assertThat(save(t, "IN_PROGRESS", Map.of("retestRequired", true)).path("retestReason").asText())
                .isEqualTo("new release");
        JsonNode done = save(t, "PASSED", Map.of("retestRequired", false));
        assertThat(done.path("retestRequired").asBoolean()).isFalse();
        assertThat(done.path("retestReason").isNull()).isTrue();

        JsonNode flagged = save(t, "PASSED", Map.of("retestRequired", true, "remarks", "check on mobile"));
        assertThat(flagged.path("retestReason").asText()).isEqualTo("check on mobile");
        assertThat(flagged.path("overallStatus").asText()).isEqualTo("RETEST_REQUIRED");
    }

    @Test
    void importingTwiceChangesNothingAndNeverRewritesAManualResult() throws Exception {
        List<Tool> tools = List.of(tool(160), tool(161), tool(162));
        String[] manual = {"PASSED", "FAILED", "PARTIAL"};
        for (int i = 0; i < 3; i++) {
            save(tools.get(i), manual[i], Map.of("remarks", "mine " + i, "expected", "e", "actual", "a"));
        }
        String mine = "select concat_ws('|', manual_status, remarks, expected_result, actual_result, suggestions, tested_by, "
                + "manual_tested_at, checklist_json, issue_type, severity, draft) from tool_test_states where tool_id = ?";
        List<String> before = tools.stream().map(t -> jdbc.queryForObject(mine, String.class, t.id())).toList();
        List<String> entries = new ArrayList<>();
        for (Tool t : tools) {
            entries.add("{\"slug\":\"%s\",\"status\":\"PASSED\",\"testedAt\":\"2026-03-01T00:00:00Z\",\"note\":\"run\"}"
                    .formatted(t.slug()));
        }
        // junk rows are reported or ignored, never fatal
        entries.add("{\"slug\":\"not-a-tool\",\"status\":\"PASSED\"}");
        entries.add("{\"slug\":\"%s\",\"status\":\"GREAT\"}".formatted(tool(163).slug()));
        evidence(entries);

        JsonNode first = ok(post(API + "/import"), null);
        assertThat(first.path("imported").asInt()).isEqualTo(3);
        assertThat(first.path("unchanged").asInt()).isEqualTo(1);
        assertThat(first.path("unknownSlugs")).hasSize(1);
        List<Integer> sizes = new ArrayList<>();
        List<Long> versions = new ArrayList<>();
        for (Tool t : tools) {
            sizes.add(history(t).size());
            versions.add(detail(t).path("version").asLong());
        }
        for (int run = 0; run < 2; run++) {
            JsonNode again = ok(post(API + "/import"), null);
            assertThat(again.path("imported").asInt()).isZero();
            assertThat(again.path("unchanged").asInt()).isEqualTo(4);
        }
        for (int i = 0; i < 3; i++) {
            Tool t = tools.get(i);
            assertThat(jdbc.queryForObject(mine, String.class, t.id())).isEqualTo(before.get(i));
            assertThat(history(t)).hasSize(sizes.get(i));
            assertThat(detail(t).path("version").asLong()).isEqualTo(versions.get(i));
            assertThat(detail(t).path("automatedStatus").asText()).isEqualTo("PASSED");
        }
    }

    @Test
    void theCsvExportHoldsExactlyTheFilteredToolsWithTheirStoredValues() throws Exception {
        mixedStates();
        Tool t = tool(170);
        String khmer = "ខ្មែរ, \"សាកល្បង\"\nបន្ទាត់ទីពីរ";
        save(t, "FAILED", Map.of("remarks", khmer, "expected", "@cmd", "severity", "CRITICAL"));

        MockHttpServletResponse r = send(post(API + "/export"), Map.of("manualStatus", "FAILED", "pageSize", 1));
        assertThat(r.getStatus()).isEqualTo(200);
        assertThat(r.getContentType()).isEqualToIgnoringCase("text/csv;charset=UTF-8");
        assertThat(r.getHeader("Content-Disposition")).contains("attachment", "tool-testing.csv");
        byte[] bytes = r.getContentAsByteArray();
        assertThat(bytes).startsWith(0xEF, 0xBB, 0xBF);
        List<List<String>> csv = parse(new String(bytes, 3, bytes.length - 3, StandardCharsets.UTF_8));
        List<String> header = csv.get(0);
        assertThat(header).hasSize(66);
        List<List<String>> rows = csv.subList(1, csv.size());
        assertThat(rows).allSatisfy(row -> assertThat(row).hasSize(66));
        assertThat(rows.stream().map(row -> row.get(1)).toList()).containsExactlyInAnyOrderElementsOf(
                jdbc.queryForList("select t.slug " + LIVE + " and s.manual_status = 'FAILED'", String.class));
        List<String> row = rows.stream().filter(x -> x.get(1).equals(t.slug())).findFirst().orElseThrow();
        assertThat(row.get(header.indexOf("Remarks"))).isEqualTo(khmer);
        assertThat(row.get(header.indexOf("Expected"))).isEqualTo("'@cmd");
        assertThat(row.get(header.indexOf("Severity"))).isEqualTo("CRITICAL");
        assertThat(row.get(header.indexOf("Manual status"))).isEqualTo("FAILED");
        assertThat(row.get(header.indexOf("Tested by"))).isEqualTo(ADMIN_EMAIL);
        assertThat(row.get(header.indexOf("Name"))).isEqualTo(detail(t).path("name").asText());

        // without filters every live tool has exactly one line
        byte[] all = send(post(API + "/export"), Map.of()).getContentAsByteArray();
        List<List<String>> every = parse(new String(all, 3, all.length - 3, StandardCharsets.UTF_8));
        assertThat(every.stream().skip(1).map(x -> x.get(1)).distinct().count())
                .isEqualTo(every.size() - 1L)
                .isEqualTo(sql(null))
                .isEqualTo(jdbc.queryForObject("select count(*) from tool_definitions where is_deleted = false", Long.class));
    }

    /** RFC 4180, independent of the writer under test. */
    private static List<List<String>> parse(String text) {
        List<List<String>> rows = new ArrayList<>();
        List<String> row = new ArrayList<>();
        var cell = java.util.regex.Pattern.compile("\\G(\"(?:[^\"]|\"\")*\"|[^\",\r\n]*)(,|\r\n)").matcher(text);
        int end = 0;
        while (cell.find()) {
            String value = cell.group(1);
            row.add(value.startsWith("\"") ? value.substring(1, value.length() - 1).replace("\"\"", "\"") : value);
            if (!cell.group(2).equals(",")) {
                rows.add(row);
                row = new ArrayList<>();
            }
            end = cell.end();
        }
        assertThat(end).isEqualTo(text.length());
        return rows;
    }
}
