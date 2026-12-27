package com.shadowtools.feature;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.fasterxml.jackson.databind.JsonNode;
import com.shadowtools.features.usage.service.UsageStatsService;
import com.shadowtools.support.AbstractApiTest;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.MvcResult;
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder;

import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

/**
 * Tool usage tracking, the staff CRUD (all inputs in the body), statistics and the public lists.
 * The context is shared with other test classes, so each test works on its own tools and checks
 * changes against what was there before.
 */
class ToolUsageApiTest extends AbstractApiTest {

    private static final String TRACK = "/api/v1/public/tool-usage/track";
    private static final String ADMIN = "/api/v1/admin/tool-usage/";

    @Autowired private UsageStatsService statsService;

    private List<String> slugs;

    @BeforeEach
    void loadSlugs() throws Exception {
        if (slugs != null) return;
        MvcResult r =
                mvc.perform(
                                // only tools visitors can open (planned Nginx engines are not tracked)
                                post("/api/v1/public/tools/all")
                                        .contentType(MediaType.APPLICATION_JSON)
                                        .content("{\"pageSize\":100,\"sortBy\":\"slug\"}"))
                        .andReturn();
        slugs = new ArrayList<>();
        for (JsonNode n : body(r).path("data").path("content")) slugs.add(n.path("slug").asText());
        assertThat(slugs.size()).isGreaterThan(70);
    }

    // ---------------------------------------------------------------- helpers

    private MockHttpServletRequestBuilder track(String slug, String openId, String ip) {
        MockHttpServletRequestBuilder b =
                post(TRACK)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"toolSlug\":\"" + slug + "\",\"openId\":\"" + openId + "\"}");
        return b.with(
                r -> {
                    r.setRemoteAddr(ip);
                    return r;
                });
    }

    private JsonNode trackOk(MockHttpServletRequestBuilder request) throws Exception {
        return body(mvc.perform(request).andExpect(status().isOk()).andReturn())
                .path("data");
    }

    private JsonNode adminPost(String path, Object payload) throws Exception {
        return body(
                        mvc.perform(
                                        admin(post(ADMIN + path))
                                                .contentType(MediaType.APPLICATION_JSON)
                                                .content(json.writeValueAsString(payload)))
                                .andExpect(status().isOk())
                                .andReturn())
                .path("data");
    }

    private MvcResult adminRaw(String path, Object payload) throws Exception {
        return mvc.perform(
                        admin(post(ADMIN + path))
                                .contentType(MediaType.APPLICATION_JSON)
                                .content(json.writeValueAsString(payload)))
                .andReturn();
    }

    private JsonNode create(Map<String, Object> payload) throws Exception {
        return body(adminRaw("create", payload)).path("data");
    }

    private long total(Map<String, Object> filter) throws Exception {
        return adminPost("all", filter).path("totalElements").asLong();
    }

    private Map<String, Object> filter(Object... kv) {
        Map<String, Object> m = new LinkedHashMap<>();
        for (int i = 0; i < kv.length; i += 2) m.put((String) kv[i], kv[i + 1]);
        return m;
    }

    private String ago(long days) {
        return LocalDateTime.now().minusDays(days).withNano(0).toString();
    }

    private long useCount(String slug) {
        return jdbc.queryForObject(
                "select use_count from tool_definitions where slug = ?", Long.class, slug);
    }

    // ---------------------------------------------------------------- tracking

    @Test
    void aGuestOpeningIsStoredOnceAndKeepsNoAddress() throws Exception {
        String slug = slugs.get(10);
        long before = total(filter("toolSlugs", List.of(slug), "actor", "GUEST"));
        long uses = useCount(slug);
        String openId = "open-" + uid() + uid();

        JsonNode first = trackOk(track(slug, openId, "203.0.113.7"));
        assertThat(first.path("recorded").asBoolean()).isTrue();

        // The browser retries with the same id: still a success, still one row.
        JsonNode retry = trackOk(track(slug, openId, "203.0.113.7"));
        assertThat(retry.path("recorded").asBoolean()).isFalse();
        assertThat(retry.path("reason").asText()).isEqualTo("DUPLICATE");
        assertThat(total(filter("toolSlugs", List.of(slug), "actor", "GUEST"))).isEqualTo(before + 1);
        assertThat(useCount(slug)).isEqualTo(uses + 1);

        JsonNode row =
                adminPost("all", filter("toolSlugs", List.of(slug), "search", slug, "actor", "GUEST", "pageSize", 1))
                        .path("content")
                        .get(0);
        assertThat(row.path("guest").asBoolean()).isTrue();
        assertThat(row.path("test").asBoolean()).isFalse();
        assertThat(row.path("userId").isNull()).isTrue();
        assertThat(row.path("source").asText()).isEqualTo("DIRECT");
        assertThat(row.path("guestKey").asText()).hasSize(10).doesNotContain("203");
        assertThat(row.toString()).doesNotContain("203.0.113.7");
    }

    @Test
    void aSignedInOpeningBelongsToTheUser() throws Exception {
        Map<String, String> user = newUser();
        String slug = slugs.get(11);

        JsonNode receipt =
                trackOk(
                        bearer(track(slug, "open-" + uid() + uid(), "203.0.113.20"), user.get("token")));
        assertThat(receipt.path("recorded").asBoolean()).isTrue();

        JsonNode rows =
                adminPost("all", filter("userId", user.get("id"), "actor", "REGISTERED")).path("content");
        assertThat(rows).hasSize(1);
        assertThat(rows.get(0).path("userEmail").asText()).isEqualTo(user.get("email"));
        assertThat(rows.get(0).path("guest").asBoolean()).isFalse();
        assertThat(rows.get(0).path("toolSlug").asText()).isEqualTo(slug);
        assertThat(rows.get(0).path("guestKey").isNull()).isTrue();
    }

    @Test
    void doubleClicksUnknownToolsAndBadInputNeverFailTheCaller() throws Exception {
        String slug = slugs.get(12);
        String ip = "203.0.113.30";

        // Same visitor, same tool, new id a moment later (page rendered twice): counted once.
        assertThat(trackOk(track(slug, "open-" + uid() + uid(), ip)).path("recorded").asBoolean())
                .isTrue();
        JsonNode twice = trackOk(track(slug, "open-" + uid() + uid(), ip));
        assertThat(twice.path("recorded").asBoolean()).isFalse();
        assertThat(twice.path("reason").asText()).isEqualTo("REPEAT");

        // A tool that does not exist is a quiet success.
        JsonNode unknown = trackOk(track("no-such-tool", "open-" + uid() + uid(), ip));
        assertThat(unknown.path("recorded").asBoolean()).isFalse();
        assertThat(unknown.path("reason").asText()).isEqualTo("UNKNOWN_TOOL");

        // A malformed id is the only thing that is refused.
        mvc.perform(track(slug, "x", ip)).andExpect(status().isBadRequest());
        mvc.perform(
                        post(TRACK)
                                .contentType(MediaType.APPLICATION_JSON)
                                .content("{\"openId\":\"open-12345678\"}"))
                .andExpect(status().isBadRequest());
    }

    @Test
    void aBusyVisitorIsQuietlyLimited() throws Exception {
        List<String> used = slugs.subList(slugs.size() - 62, slugs.size());
        String ip = "203.0.113.40";
        int recorded = 0;
        String lastReason = "";
        for (String slug : used) {
            JsonNode r = trackOk(track(slug, "open-" + uid() + uid(), ip));
            if (r.path("recorded").asBoolean()) recorded++;
            else lastReason = r.path("reason").asText();
        }
        assertThat(recorded).isEqualTo(60);
        assertThat(lastReason).isEqualTo("RATE_LIMITED");

        // Clean up so later statistics are not skewed.
        adminPost("delete-all", filter("toolSlugs", used, "actor", "GUEST", "confirm", true));
        statsService.evictPublicCache();
    }

    @Test
    void staffOpeningsAreTestRowsAndStayOutOfPublicLists() throws Exception {
        String slug = slugs.get(13);
        long publicBefore = total(filter("toolSlugs", List.of(slug), "test", false));
        long uses = useCount(slug);

        JsonNode r =
                trackOk(admin(track(slug, "open-" + uid() + uid(), "203.0.113.50")));
        assertThat(r.path("recorded").asBoolean()).isTrue();

        assertThat(total(filter("toolSlugs", List.of(slug), "test", false))).isEqualTo(publicBefore);
        assertThat(total(filter("toolSlugs", List.of(slug), "test", true))).isGreaterThanOrEqualTo(1);
        assertThat(useCount(slug)).isEqualTo(uses);
    }

    // ---------------------------------------------------------------- CRUD

    @Test
    void staffCreatesReadsUpdatesAndDeletesWithEverythingInTheBody() throws Exception {
        Map<String, String> user = newUser();
        String a = slugs.get(14);
        String b = slugs.get(15);
        long usesA = useCount(a);

        JsonNode created =
                create(filter("toolSlug", a, "userId", user.get("id"), "occurredAt", ago(1)));
        String id = created.path("id").asText();
        assertThat(created.path("source").asText()).isEqualTo("MANUAL");
        assertThat(created.path("userEmail").asText()).isEqualTo(user.get("email"));
        assertThat(created.path("categorySlug").asText()).isNotBlank();
        assertThat(useCount(a)).isEqualTo(usesA + 1);

        JsonNode got = adminPost("get", filter("id", id));
        assertThat(got.path("toolSlug").asText()).isEqualTo(a);

        // Move it to another tool, make it a guest row and a test row.
        JsonNode updated =
                adminPost(
                        "update",
                        filter(
                                "id", id, "toolSlug", b, "clearUser", true, "guestKey", "kiosk-1",
                                "source", "SEARCH", "test", true));
        assertThat(updated.path("toolSlug").asText()).isEqualTo(b);
        assertThat(updated.path("guest").asBoolean()).isTrue();
        assertThat(updated.path("source").asText()).isEqualTo("SEARCH");
        assertThat(updated.path("test").asBoolean()).isTrue();
        assertThat(useCount(a)).isEqualTo(usesA);

        adminPost("delete", filter("id", id));
        assertThat(adminRaw("get", filter("id", id)).getResponse().getStatus()).isEqualTo(404);
        assertThat(adminRaw("delete", filter("id", id)).getResponse().getStatus()).isEqualTo(404);
    }

    @Test
    void createRejectsUnknownToolUserAndMissingFields() throws Exception {
        assertThat(adminRaw("create", filter("toolSlug", "nope-nope")).getResponse().getStatus())
                .isEqualTo(404);
        assertThat(
                        adminRaw(
                                        "create",
                                        filter("toolSlug", slugs.get(0), "userId", "11111111-1111-1111-1111-111111111111"))
                                .getResponse()
                                .getStatus())
                .isEqualTo(404);
        assertThat(adminRaw("create", filter("source", "SEARCH")).getResponse().getStatus())
                .isEqualTo(400);
        assertThat(adminRaw("get", filter()).getResponse().getStatus()).isEqualTo(400);
    }

    @Test
    void listFiltersSortsAndPages() throws Exception {
        String slug = slugs.get(16);
        Map<String, String> user = newUser();
        // Five rows on different days; two belong to the user.
        for (int i = 1; i <= 3; i++) create(filter("toolSlug", slug, "occurredAt", ago(i * 3L), "source", "CATEGORY"));
        for (int i = 1; i <= 2; i++) create(filter("toolSlug", slug, "userId", user.get("id"), "occurredAt", ago(i), "source", "SHARE"));
        create(filter("toolSlug", slug, "occurredAt", ago(2), "test", true));

        Map<String, Object> mine = filter("toolSlugs", List.of(slug), "test", false);
        assertThat(total(mine)).isEqualTo(5);
        assertThat(total(filter("toolSlugs", List.of(slug), "test", true))).isEqualTo(1);
        assertThat(total(filter("toolSlugs", List.of(slug)))).isEqualTo(6);
        assertThat(total(filter("toolSlugs", List.of(slug), "test", false, "actor", "GUEST"))).isEqualTo(3);
        assertThat(total(filter("toolSlugs", List.of(slug), "test", false, "actor", "REGISTERED"))).isEqualTo(2);
        assertThat(total(filter("toolSlugs", List.of(slug), "source", "SHARE"))).isEqualTo(2);
        assertThat(total(filter("toolSlugs", List.of(slug), "userId", user.get("id")))).isEqualTo(2);

        // Date range: the two rows from the last 2 days (the 2-days-ago test row is excluded by test=false).
        assertThat(total(filter("toolSlugs", List.of(slug), "test", false, "from", ago(2).substring(0, 10) + "T00:00:00"))).isEqualTo(2);
        assertThat(total(filter("toolSlugs", List.of(slug), "test", false, "to", ago(5)))).isEqualTo(2);

        // Search by tool slug, by the user's email and by category.
        assertThat(total(filter("search", slug, "test", false))).isEqualTo(5);
        assertThat(total(filter("search", user.get("email")))).isEqualTo(2);
        assertThat(total(filter("search", "zzz-no-match-" + uid()))).isEqualTo(0);
        String category = create(filter("toolSlug", slug, "test", true)).path("categorySlug").asText();
        assertThat(total(filter("categorySlug", category, "toolSlugs", List.of(slug), "test", false))).isEqualTo(5);

        // Sorting and paging.
        JsonNode page1 = adminPost("all", filter("toolSlugs", List.of(slug), "test", false, "sortBy", "occurredAt", "sortDirection", "ASC", "pageSize", 2, "pageNo", 1));
        assertThat(page1.path("totalPages").asInt()).isEqualTo(3);
        assertThat(page1.path("content")).hasSize(2);
        assertThat(page1.path("hasNext").asBoolean()).isTrue();
        String firstOldest = page1.path("content").get(0).path("occurredAt").asText();
        JsonNode newest = adminPost("all", filter("toolSlugs", List.of(slug), "test", false, "sortBy", "occurredAt", "sortDirection", "DESC", "pageSize", 1));
        assertThat(newest.path("content").get(0).path("occurredAt").asText()).isGreaterThan(firstOldest);
        JsonNode byEmail = adminPost("all", filter("toolSlugs", List.of(slug), "test", false, "sortBy", "userEmail", "sortDirection", "ASC"));
        assertThat(byEmail.path("content")).hasSize(5);
        assertThat(adminRaw("all", filter("sortBy", "id; drop")).getResponse().getStatus()).isEqualTo(400);
        assertThat(adminRaw("all", filter("sortBy", "password")).getResponse().getStatus()).isEqualTo(400);
        assertThat(adminRaw("all", filter("pageSize", 500)).getResponse().getStatus()).isEqualTo(400);
        assertThat(adminRaw("all", filter("actor", "ROBOT")).getResponse().getStatus()).isEqualTo(400);
    }

    @Test
    void bulkDeleteNeedsConfirmAndOnlyRemovesMatches() throws Exception {
        String slug = slugs.get(17);
        String other = slugs.get(18);
        for (int i = 0; i < 3; i++) create(filter("toolSlug", slug));
        create(filter("toolSlug", other));
        long usesOther = useCount(other);

        assertThat(adminRaw("delete-all", filter("toolSlugs", List.of(slug))).getResponse().getStatus()).isEqualTo(400);
        assertThat(total(filter("toolSlugs", List.of(slug)))).isEqualTo(3);

        JsonNode result = adminPost("delete-all", filter("toolSlugs", List.of(slug), "confirm", true));
        assertThat(result.path("deleted").asLong()).isEqualTo(3);
        assertThat(total(filter("toolSlugs", List.of(slug)))).isEqualTo(0);
        assertThat(total(filter("toolSlugs", List.of(other)))).isEqualTo(1);
        assertThat(useCount(slug)).isEqualTo(0);
        assertThat(useCount(other)).isEqualTo(usesOther);
    }

    @Test
    void exportIsCsvAndDefusesFormulas() throws Exception {
        String slug = slugs.get(19);
        create(filter("toolSlug", slug, "guestKey", "=cmd|calc"));
        create(filter("toolSlug", slug, "source", "SHARE"));

        MvcResult r =
                mvc.perform(
                                admin(post(ADMIN + "export"))
                                        .contentType(MediaType.APPLICATION_JSON)
                                        .content(json.writeValueAsString(filter("toolSlugs", List.of(slug), "maxRows", 10))))
                        .andExpect(status().isOk())
                        .andReturn();
        assertThat(r.getResponse().getContentType()).startsWith("text/csv");
        assertThat(r.getResponse().getHeader("Content-Disposition")).contains("attachment").contains(".csv");
        String csv = r.getResponse().getContentAsString();
        assertThat(csv).contains("id,occurredAt,toolSlug,toolName,category,actor");
        assertThat(csv.lines().filter(l -> l.contains("\"" + slug + "\"")).count()).isEqualTo(2);
        assertThat(csv).contains("\"'=cmd|calc\"").doesNotContain(",\"=cmd");

        // maxRows caps the file.
        MvcResult capped =
                mvc.perform(
                                admin(post(ADMIN + "export"))
                                        .contentType(MediaType.APPLICATION_JSON)
                                        .content(json.writeValueAsString(filter("toolSlugs", List.of(slug), "maxRows", 1))))
                        .andReturn();
        assertThat(capped.getResponse().getContentAsString().lines().filter(l -> l.contains("\"" + slug + "\"")).count()).isEqualTo(1);
        assertThat(adminRaw("export", filter("maxRows", 0)).getResponse().getStatus()).isEqualTo(400);
    }

    @Test
    void exportContinuesThroughRowsWithTheSameTimestamp() throws Exception {
        String slug = slugs.get(19);
        var toolId = jdbc.queryForObject("select id from tool_definitions where slug = ?", java.util.UUID.class, slug);
        var stamp = java.time.LocalDateTime.of(2025, 2, 3, 4, 5);
        String marker = "export-" + uid();
        var ids = java.util.stream.IntStream.range(0, 1002)
                .mapToObj(i -> java.util.UUID.randomUUID()).toList();
        jdbc.batchUpdate("""
                insert into tool_usage_logs (id, created_at, tool_id, tool_slug, open_id, source, occurred_at, guest_key)
                values (?, current_timestamp, ?, ?, ?, 'MANUAL', ?, ?)
                """, ids, 1002, (statement, id) -> {
            statement.setObject(1, id);
            statement.setObject(2, toolId);
            statement.setString(3, slug);
            statement.setString(4, id.toString());
            statement.setObject(5, stamp);
            statement.setString(6, marker);
        });
        try {
            var expected = jdbc.queryForList("select id from tool_usage_logs where guest_key = ? order by id desc",
                    java.util.UUID.class, marker);
            var result = mvc.perform(admin(post(ADMIN + "export")).contentType(MediaType.APPLICATION_JSON)
                            .content(json.writeValueAsString(filter("toolSlugs", List.of(slug),
                                    "from", stamp, "to", stamp, "maxRows", 1001))))
                    .andExpect(status().isOk()).andReturn();
            var exported = result.getResponse().getContentAsString().lines().skip(1)
                    .map(line -> java.util.UUID.fromString(line.substring(1, 37))).toList();
            assertThat(exported).containsExactlyElementsOf(expected.subList(0, 1001));
        } finally {
            jdbc.update("delete from tool_usage_logs where guest_key = ?", marker);
        }
    }

    // ---------------------------------------------------------------- statistics

    @Test
    void statsCountOnlyRealRowsAndKeepTestRowsOut() throws Exception {
        String a = slugs.get(0);
        String b = slugs.get(1);
        String c = slugs.get(2);
        Map<String, String> user = newUser();

        JsonNode before = adminPost("stats", filter("days", 30, "limit", 50));
        JsonNode beforeAll = adminPost("stats", filter("days", 30, "limit", 50, "includeTest", true));

        // Tool A: 3 guest + 2 user rows (the user rows are from yesterday). Tool B: one test row.
        // Tool C: 2 rows 40 days ago, then 5 today, so it is trending (+150%).
        for (int i = 0; i < 3; i++) create(filter("toolSlug", a));
        for (int i = 0; i < 2; i++) create(filter("toolSlug", a, "userId", user.get("id"), "occurredAt", ago(1)));
        create(filter("toolSlug", b, "test", true));
        for (int i = 0; i < 2; i++) create(filter("toolSlug", c, "occurredAt", ago(40)));
        for (int i = 0; i < 5; i++) create(filter("toolSlug", c));

        JsonNode after = adminPost("stats", filter("days", 30, "limit", 50));
        assertThat(after.path("totalViews").asLong() - before.path("totalViews").asLong()).isEqualTo(12);
        assertThat(after.path("viewsToday").asLong() - before.path("viewsToday").asLong()).isEqualTo(8);
        assertThat(after.path("views7d").asLong() - before.path("views7d").asLong()).isEqualTo(10);
        assertThat(after.path("views30d").asLong() - before.path("views30d").asLong()).isEqualTo(10);
        assertThat(after.path("viewsInWindow").asLong() - before.path("viewsInWindow").asLong()).isEqualTo(10);
        assertThat(after.path("registeredViews").asLong() - before.path("registeredViews").asLong()).isEqualTo(2);
        assertThat(after.path("guestViews").asLong() - before.path("guestViews").asLong()).isEqualTo(8);
        assertThat(after.path("uniqueUsers").asLong() - before.path("uniqueUsers").asLong()).isEqualTo(1);
        assertThat(after.path("testRecords").asLong() - before.path("testRecords").asLong()).isEqualTo(1);

        // Test rows only show up when asked for.
        JsonNode afterAll = adminPost("stats", filter("days", 30, "limit", 50, "includeTest", true));
        assertThat(afterAll.path("totalViews").asLong() - beforeAll.path("totalViews").asLong()).isEqualTo(13);
        assertThat(rank(after.path("popular"), b)).isNull();
        assertThat(rank(afterAll.path("popular"), b).path("views").asLong()).isEqualTo(1);

        // Daily series: one entry per day of the window, today is last and holds today's rows.
        JsonNode daily = after.path("daily");
        assertThat(daily).hasSize(30);
        JsonNode todayBefore = before.path("daily").get(29);
        JsonNode todayAfter = daily.get(29);
        assertThat(todayAfter.path("total").asLong() - todayBefore.path("total").asLong()).isEqualTo(8);
        assertThat(todayAfter.path("registered").asLong() - todayBefore.path("registered").asLong()).isEqualTo(0);
        assertThat(daily.get(28).path("registered").asLong() - before.path("daily").get(28).path("registered").asLong()).isEqualTo(2);

        // Popular and trending are built from the rows.
        assertThat(rank(after.path("popular"), a).path("views").asLong()).isEqualTo(5);
        assertThat(rank(after.path("popular"), c).path("views").asLong()).isEqualTo(5);
        JsonNode trending = rank(after.path("trending"), c);
        assertThat(trending.path("views").asLong()).isEqualTo(5);
        assertThat(trending.path("previousViews").asLong()).isEqualTo(2);
        assertThat(trending.path("growthPercent").asDouble()).isEqualTo(150.0);
        assertThat(after.path("categories")).isNotEmpty();
        assertThat(after.path("recent")).isNotEmpty();
        after.path("recent").forEach(row -> assertThat(row.path("test").asBoolean()).isFalse());
    }

    @Test
    void publicListsCountOnlyRealRowsOfVisibleTools() throws Exception {
        String hot = slugs.get(3);
        String hidden = slugs.get(4);
        String testOnly = slugs.get(5);
        for (int i = 0; i < 4; i++) create(filter("toolSlug", hot));
        for (int i = 0; i < 9; i++) create(filter("toolSlug", testOnly, "test", true));
        for (int i = 0; i < 6; i++) create(filter("toolSlug", hidden));
        create(filter("toolSlug", hot, "occurredAt", ago(20)));

        // Take one tool off the public site: it must leave the public list but not the admin one.
        jdbc.update("update tool_definitions set enabled = false where slug = ?", hidden);
        statsService.evictPublicCache();
        try {
            JsonNode popular =
                    body(
                                    mvc.perform(
                                                    post("/api/v1/public/tool-usage/popular")
                                                            .contentType(MediaType.APPLICATION_JSON)
                                                            .content("{\"days\":7,\"limit\":50}"))
                                            .andExpect(status().isOk())
                                            .andReturn())
                            .path("data");
            assertThat(rank(popular, hot).path("views").asLong()).isEqualTo(4);
            assertThat(rank(popular, testOnly)).isNull();
            assertThat(rank(popular, hidden)).isNull();
            assertThat(rank(adminPost("stats", filter("days", 7, "limit", 50)).path("popular"), hidden)
                            .path("views")
                            .asLong())
                    .isEqualTo(6);

            // 30 days: the older row counts too. Trending compares with the 30 days before.
            JsonNode month =
                    body(
                                    mvc.perform(
                                                    post("/api/v1/public/tool-usage/popular")
                                                            .contentType(MediaType.APPLICATION_JSON)
                                                            .content("{\"days\":30,\"limit\":50}"))
                                            .andReturn())
                            .path("data");
            assertThat(rank(month, hot).path("views").asLong()).isEqualTo(5);

            // No body at all still works (defaults), and the lists are ranked 1..n.
            JsonNode trending =
                    body(mvc.perform(post("/api/v1/public/tool-usage/trending")).andExpect(status().isOk()).andReturn())
                            .path("data");
            for (int i = 0; i < trending.size(); i++)
                assertThat(trending.get(i).path("rank").asInt()).isEqualTo(i + 1);
            assertThat(rank(trending, hot)).isNotNull();
            assertThat(rank(trending, testOnly)).isNull();
            assertThat(mvc.perform(post("/api/v1/public/tool-usage/popular").contentType(MediaType.APPLICATION_JSON).content("{\"limit\":0}")).andReturn().getResponse().getStatus()).isEqualTo(400);
        } finally {
            jdbc.update("update tool_definitions set enabled = true where slug = ?", hidden);
            statsService.evictPublicCache();
        }
    }

    private JsonNode rank(JsonNode list, String slug) {
        for (JsonNode n : list) if (n.path("slug").asText().equals(slug)) return n;
        return null;
    }

    // ---------------------------------------------------------------- security

    @Test
    void onlyAdministratorsManageUsageRecords() throws Exception {
        String user = newUser().get("token");
        for (String path : List.of("create", "get", "all", "update", "delete", "delete-all", "export", "stats")) {
            mvc.perform(post(ADMIN + path).contentType(MediaType.APPLICATION_JSON).content("{}"))
                    .andExpect(status().isUnauthorized());
            mvc.perform(bearer(post(ADMIN + path).contentType(MediaType.APPLICATION_JSON).content("{}"), user))
                    .andExpect(status().isForbidden());
        }

        // There are no path-variable or query-style versions of the CRUD calls.
        mvc.perform(admin(get(ADMIN + "11111111-1111-1111-1111-111111111111"))).andExpect(status().is4xxClientError());
    }

    @Test
    void trackingAndPublicListsNeedNoLogin() throws Exception {
        mvc.perform(track(slugs.get(20), "open-" + uid() + uid(), "203.0.113.60")).andExpect(status().isOk());
        mvc.perform(post("/api/v1/public/tool-usage/popular").contentType(MediaType.APPLICATION_JSON).content("{}"))
                .andExpect(status().isOk());
    }
}
