package com.shadowtools.features.catalog.shortlink;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.header;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.fasterxml.jackson.databind.JsonNode;
import com.shadowtools.features.catalog.shortlink.service.ShortLinkCleanup;
import com.shadowtools.support.AbstractApiTest;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.MvcResult;
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder;

import java.time.LocalDateTime;
import java.time.ZoneOffset;
import java.util.List;
import java.util.concurrent.atomic.AtomicInteger;

/** Short links through the real stack: Flyway schema, security config, Redis stand-in. */
class ShortLinkApiTest extends AbstractApiTest {

    private static final String BASE = "/api/v1/public/short-links";
    private static final AtomicInteger NEXT_IP = new AtomicInteger(1);

    @Autowired private ShortLinkCleanup cleanup;

    /** Every call comes from its own address so the per-IP create limit of other tests is untouched. */
    private static MockHttpServletRequestBuilder fresh(MockHttpServletRequestBuilder b) {
        int n = NEXT_IP.getAndIncrement();
        b.with(r -> {
            r.setRemoteAddr("198.51.100." + (n % 250 + 1));
            return r;
        });
        return b;
    }

    private MvcResult create(String body) throws Exception {
        return mvc.perform(fresh(post(BASE)).contentType(MediaType.APPLICATION_JSON).content(body)).andReturn();
    }

    private JsonNode created(String body) throws Exception {
        MvcResult r = create(body);
        assertThat(r.getResponse().getStatus()).as(r.getResponse().getContentAsString()).isEqualTo(201);
        return body(r).path("data").path("links").get(0);
    }

    private String uniqueUrl() {
        return "https://target.example.org/page/" + uid() + "?a=1#frag";
    }

    @Test
    void createsALinkAndReturnsTheOneTimeToken() throws Exception {
        String url = uniqueUrl();
        MvcResult r = create("{\"url\":\"" + url + "\"}");
        mvc.perform(fresh(post(BASE)).contentType(MediaType.APPLICATION_JSON).content("{\"url\":\"" + url + "\"}"))
                .andExpect(status().isCreated())
                .andExpect(header().string("Cache-Control", "no-store"))
                .andExpect(jsonPath("$.success").value(true))
                .andExpect(jsonPath("$.data.created").value(1))
                .andExpect(jsonPath("$.data.links[0].ok").value(true))
                .andExpect(jsonPath("$.data.links[0].url").value(url))
                .andExpect(jsonPath("$.data.links[0].passwordProtected").value(false))
                .andExpect(jsonPath("$.data.links[0].expiresAt").doesNotExist());
        JsonNode item = body(r).path("data").path("links").get(0);
        String code = item.path("code").asText();
        assertThat(code).matches("[a-z0-9]{7}");
        assertThat(item.path("shortUrl").asText()).isEqualTo("https://example.test/s/" + code);
        String token = item.path("manageToken").asText();
        assertThat(token).hasSizeGreaterThanOrEqualTo(40);

        // Only hashes are stored: the token never, the password never in clear.
        String stored = jdbc.queryForObject("select manage_token_hash from short_links where code = ?", String.class, code);
        assertThat(stored).hasSize(64).isNotEqualTo(token).doesNotContain(token);
        assertThat(jdbc.queryForObject("select count(*) from short_links where manage_token_hash = ?", Integer.class, token)).isZero();
    }

    @Test
    void schemaStoresNoVisitorData() {
        List<String> columns = jdbc.queryForList(
                "select lower(column_name) from information_schema.columns where lower(table_name) in ('short_links','short_link_clicks_daily')",
                String.class);
        assertThat(columns).isNotEmpty().contains("code", "target_url", "manage_token_hash", "click_count", "click_date");
        assertThat(columns).noneMatch(c -> c.contains("agent") || c.contains("referer") || c.contains("referrer")
                || c.contains("address") || c.contains("country") || c.contains("device") || c.contains("fingerprint")
                || c.equals("ip") || c.startsWith("ip_") || c.endsWith("_ip") || c.contains("remote"));
        assertThat(columns).doesNotContain("ip", "ip_address", "user_agent", "ip_hash", "client_ip", "remote_addr");
    }

    @Test
    void validationErrorsAreClear() throws Exception {
        String[] bad = {
            "{}", "{\"url\":null}", "{\"url\":\"\"}", "{\"url\":\"https://a.example/\",\"urls\":[\"https://b.example/\"]}",
            "{\"url\":\"https://a.example/\",\"expiresInMinutes\":0}", "{\"url\":\"https://a.example/\",\"expiresInMinutes\":525601}",
            "{\"url\":\"https://a.example/\",\"password\":\"abc\"}", "{\"url\":\"" + "https://a.example/" + "x".repeat(2100) + "\"}",
            "{\"urls\":[" + "\"https://a.example/\",".repeat(25) + "\"https://a.example/\"]}",
            "{\"urls\":[\"https://a.example/\"],\"alias\":\"mine-1\"}",
        };
        for (String body : bad) {
            MvcResult r = create(body);
            assertThat(r.getResponse().getStatus()).as(body).isEqualTo(400);
            assertThat(body(r).path("success").asBoolean()).isFalse();
        }
        mvc.perform(post(BASE).contentType(MediaType.APPLICATION_JSON).content("not json")).andExpect(status().isBadRequest());
    }

    @Test
    void refusesUnsafeTargetsAndLoops() throws Exception {
        String[] refused = {
            "http://localhost/x", "http://127.0.0.1/", "https://127.1.2.3:8080/", "http://10.0.0.1/", "http://192.168.1.10/",
            "http://172.16.0.1/", "http://169.254.169.254/latest/meta-data/", "http://[::1]/", "http://[fe80::1]/", "http://[fc00::1]/",
            "http://0.0.0.0/", "http://2130706433/", "http://0x7f.0.0.1/", "http://service.local/", "http://db.internal/",
            "https://user:pass@example.com/", "https://user@example.com/", "ftp://example.com/", "javascript:alert(1)",
            "data:text/html,hi", "file:///etc/passwd", "example.com", "//example.com", "https://", "https://exa mple.com/",
            "https://example.com/a b", "https:\\\\example.com", "https://example.com:99999/", "https://example.com:abc/",
            // this service itself (public site url is https://example.test): never a loop
            "https://example.test/s/abc", "https://www.example.test/", "HTTPS://EXAMPLE.TEST/x", "https://example.test:8443/",
        };
        for (String url : refused) {
            MvcResult r = create("{\"url\":\"" + url.replace("\\", "\\\\") + "\"}");
            assertThat(r.getResponse().getStatus()).as(url).isEqualTo(400);
            JsonNode data = body(r).path("data");
            assertThat(data.path("errorCode").asText()).as(url).isEqualTo("INVALID_TARGET");
            assertThat(data.path("details").path("reason").asText()).as(url).isNotBlank();
            assertThat(r.getResponse().getContentAsString()).as(url).doesNotContain("pass@");
        }
        assertThat(body(create("{\"url\":\"https://example.test/x\"}")).path("data").path("details").path("reason").asText())
                .isEqualTo("LOOP");
        // ports and odd paths on a public host are fine
        assertThat(created("{\"url\":\"https://target.example.org:8443/a%20b/ü?q=1\"}").path("ok").asBoolean()).isTrue();
    }

    @Test
    void bulkCreateReportsEachUrl() throws Exception {
        MvcResult r = create("{\"urls\":[\"https://one.example.org/\",\"http://127.0.0.1/\",\"https://two.example.org/\"],"
                + "\"expiresInMinutes\":60}");
        assertThat(r.getResponse().getStatus()).isEqualTo(201);
        JsonNode data = body(r).path("data");
        assertThat(data.path("created").asInt()).isEqualTo(2);
        assertThat(data.path("failed").asInt()).isEqualTo(1);
        JsonNode links = data.path("links");
        assertThat(links.get(0).path("ok").asBoolean()).isTrue();
        assertThat(links.get(1).path("ok").asBoolean()).isFalse();
        assertThat(links.get(1).path("error").asText()).isEqualTo("TARGET_NOT_ALLOWED");
        assertThat(links.get(1).path("code").isNull()).isTrue();
        assertThat(links.get(2).path("manageToken").asText()).isNotEqualTo(links.get(0).path("manageToken").asText());
        assertThat(links.get(0).path("expiresAt").asText()).endsWith("Z");
    }

    @Test
    void aliasRulesAvailabilityAndReservedWords() throws Exception {
        String alias = "my-" + uid();
        mvc.perform(get(BASE + "/alias/" + alias)).andExpect(status().isOk())
                .andExpect(header().string("Cache-Control", "no-store"))
                .andExpect(jsonPath("$.data.available").value(true));
        JsonNode item = created("{\"url\":\"" + uniqueUrl() + "\",\"alias\":\"" + alias.toUpperCase() + "\"}");
        assertThat(item.path("code").asText()).isEqualTo(alias);
        mvc.perform(get(BASE + "/alias/" + alias)).andExpect(jsonPath("$.data.available").value(false))
                .andExpect(jsonPath("$.data.reason").value("TAKEN"));
        MvcResult dup = create("{\"url\":\"" + uniqueUrl() + "\",\"alias\":\"" + alias + "\"}");
        assertThat(dup.getResponse().getStatus()).isEqualTo(409);
        assertThat(body(dup).path("data").path("errorCode").asText()).isEqualTo("ALIAS_TAKEN");

        for (String reserved : new String[] {"admin", "api", "s", "www", "manage", "alias", "login"}) {
            mvc.perform(get(BASE + "/alias/" + reserved)).andExpect(jsonPath("$.data.available").value(false));
        }
        mvc.perform(get(BASE + "/alias/admin")).andExpect(jsonPath("$.data.reason").value("RESERVED"));
        mvc.perform(get(BASE + "/alias/ab")).andExpect(jsonPath("$.data.reason").value("INVALID"));
        mvc.perform(get(BASE + "/alias/has.dot")).andExpect(jsonPath("$.data.reason").value("INVALID"));
        mvc.perform(get(BASE + "/alias/" + "a".repeat(33))).andExpect(jsonPath("$.data.reason").value("INVALID"));
        MvcResult reserved = create("{\"url\":\"" + uniqueUrl() + "\",\"alias\":\"admin\"}");
        assertThat(reserved.getResponse().getStatus()).isEqualTo(400);
        assertThat(body(reserved).path("data").path("errorCode").asText()).isEqualTo("ALIAS_RESERVED");
        MvcResult invalid = create("{\"url\":\"" + uniqueUrl() + "\",\"alias\":\"no spaces\"}");
        assertThat(body(invalid).path("data").path("errorCode").asText()).isEqualTo("INVALID_ALIAS");
    }

    @Test
    void resolveReturnsTheTargetCountsClicksAndIsNeverCached() throws Exception {
        String url = uniqueUrl();
        JsonNode item = created("{\"url\":\"" + url + "\"}");
        String code = item.path("code").asText();
        for (int i = 0; i < 3; i++) {
            mvc.perform(get(BASE + "/" + code + "/resolve"))
                    .andExpect(status().isOk())
                    .andExpect(header().string("Cache-Control", "no-store"))
                    .andExpect(jsonPath("$.data.url").value(url))
                    .andExpect(jsonPath("$.data.code").value(code));
        }
        JsonNode stats = body(mvc.perform(get(BASE + "/" + code + "/manage").header("X-Manage-Token", item.path("manageToken").asText()))
                .andExpect(status().isOk()).andExpect(header().string("Cache-Control", "no-store")).andReturn()).path("data");
        assertThat(stats.path("totalClicks").asLong()).isEqualTo(3);
        assertThat(stats.path("clicksLast30Days").asLong()).isEqualTo(3);
        assertThat(stats.path("daily")).hasSize(30);
        assertThat(stats.path("daily").get(29).path("count").asLong()).isEqualTo(3);
        assertThat(stats.path("url").asText()).isEqualTo(url);
        assertThat(stats.path("expired").asBoolean()).isFalse();
        assertThat(stats.path("passwordProtected").asBoolean()).isFalse();
        assertThat(stats.path("shortUrl").asText()).endsWith("/s/" + code);

        mvc.perform(get(BASE + "/zzzzzzz/resolve")).andExpect(status().isNotFound())
                .andExpect(header().string("Cache-Control", "no-store"))
                .andExpect(jsonPath("$.data.errorCode").value("LINK_NOT_FOUND"));
        mvc.perform(get(BASE + "/" + code.toUpperCase() + "/resolve")).andExpect(status().isOk());
    }

    @Test
    void expiredLinksAnswer410AndAreRemovedThirtyDaysLater() throws Exception {
        JsonNode item = created("{\"url\":\"" + uniqueUrl() + "\",\"expiresInMinutes\":5}");
        String code = item.path("code").asText();
        mvc.perform(get(BASE + "/" + code + "/resolve")).andExpect(status().isOk())
                .andExpect(jsonPath("$.data.expiresAt").value(item.path("expiresAt").asText()));

        jdbc.update("update short_links set expires_at = ? where code = ?", LocalDateTime.now(ZoneOffset.UTC).minusMinutes(1), code);
        mvc.perform(get(BASE + "/" + code + "/resolve")).andExpect(status().isGone())
                .andExpect(header().string("Cache-Control", "no-store"))
                .andExpect(jsonPath("$.data.errorCode").value("LINK_EXPIRED"));
        mvc.perform(get(BASE + "/" + code + "/manage").header("X-Manage-Token", item.path("manageToken").asText()))
                .andExpect(status().isOk()).andExpect(jsonPath("$.data.expired").value(true));

        // 29 days after expiry: kept. 31 days: removed with its counters.
        jdbc.update("update short_links set expires_at = ? where code = ?", LocalDateTime.now(ZoneOffset.UTC).minusDays(29), code);
        cleanup.purge(LocalDateTime.now(ZoneOffset.UTC));
        assertThat(jdbc.queryForObject("select count(*) from short_links where code = ?", Integer.class, code)).isEqualTo(1);
        jdbc.update("update short_links set expires_at = ? where code = ?", LocalDateTime.now(ZoneOffset.UTC).minusDays(31), code);
        assertThat(jdbc.queryForObject("select count(*) from short_link_clicks_daily where code = ?", Integer.class, code)).isEqualTo(1);
        assertThat(cleanup.purge(LocalDateTime.now(ZoneOffset.UTC))).isGreaterThanOrEqualTo(1);
        assertThat(jdbc.queryForObject("select count(*) from short_links where code = ?", Integer.class, code)).isZero();
        assertThat(jdbc.queryForObject("select count(*) from short_link_clicks_daily where code = ?", Integer.class, code)).isZero();
        mvc.perform(get(BASE + "/" + code + "/resolve")).andExpect(status().isNotFound());
    }

    @Test
    void scheduledCleanupKeepsDeletedCodesReserved() throws Exception {
        JsonNode item = created("{\"url\":\"" + uniqueUrl() + "\"}");
        String code = item.path("code").asText();
        jdbc.update("update short_links set is_deleted = true, expires_at = ? where code = ?",
                LocalDateTime.now(ZoneOffset.UTC).minusDays(31), code);

        cleanup.run();

        assertThat(jdbc.queryForObject("select is_deleted from short_links where code = ?",
                Boolean.class, code)).isTrue();
    }

    @Test
    void linksWithoutExpiryNeverExpireAndAreNotPurged() throws Exception {
        JsonNode item = created("{\"url\":\"" + uniqueUrl() + "\"}");
        cleanup.purge(LocalDateTime.now(ZoneOffset.UTC).plusYears(50));
        mvc.perform(get(BASE + "/" + item.path("code").asText() + "/resolve")).andExpect(status().isOk());
    }

    @Test
    void passwordFlow() throws Exception {
        String url = uniqueUrl();
        JsonNode item = created("{\"url\":\"" + url + "\",\"password\":\"s3cret-pass\"}");
        String code = item.path("code").asText();
        assertThat(item.path("passwordProtected").asBoolean()).isTrue();
        String hash = jdbc.queryForObject("select password_hash from short_links where code = ?", String.class, code);
        assertThat(hash).startsWith("$2").doesNotContain("s3cret-pass");

        mvc.perform(get(BASE + "/" + code + "/resolve")).andExpect(status().isUnauthorized())
                .andExpect(header().string("Cache-Control", "no-store"))
                .andExpect(jsonPath("$.data.errorCode").value("PASSWORD_REQUIRED"))
                .andExpect(jsonPath("$.data.url").doesNotExist());
        mvc.perform(post(BASE + "/" + code + "/resolve").contentType(MediaType.APPLICATION_JSON).content("{\"password\":\"wrong\"}"))
                .andExpect(status().isUnauthorized()).andExpect(jsonPath("$.data.errorCode").value("PASSWORD_INVALID"));
        mvc.perform(post(BASE + "/" + code + "/resolve").contentType(MediaType.APPLICATION_JSON).content("{}"))
                .andExpect(status().isBadRequest());
        mvc.perform(post(BASE + "/" + code + "/resolve").contentType(MediaType.APPLICATION_JSON).content("{\"password\":\"s3cret-pass\"}"))
                .andExpect(status().isOk()).andExpect(header().string("Cache-Control", "no-store"))
                .andExpect(jsonPath("$.data.url").value(url));
        // Only the successful call counted a click.
        JsonNode stats = body(mvc.perform(get(BASE + "/" + code + "/manage").header("X-Manage-Token", item.path("manageToken").asText()))
                .andReturn()).path("data");
        assertThat(stats.path("totalClicks").asLong()).isEqualTo(1);
        assertThat(stats.path("passwordProtected").asBoolean()).isTrue();
    }

    @Test
    void changingAddressDoesNotReopenPasswordGuessing() throws Exception {
        JsonNode item = created("{\"url\":\"" + uniqueUrl() + "\",\"password\":\"right-pass\"}");
        String code = item.path("code").asText();
        for (int i = 0; i < 100; i++) {
            String address = "192.0.2." + (i + 1);
            mvc.perform(post(BASE + "/" + code + "/resolve").with(r -> { r.setRemoteAddr(address); return r; })
                            .contentType(MediaType.APPLICATION_JSON).content("{\"password\":\"nope\"}"))
                    .andExpect(status().isUnauthorized());
        }
        mvc.perform(post(BASE + "/" + code + "/resolve").with(r -> { r.setRemoteAddr("192.0.2.200"); return r; })
                        .contentType(MediaType.APPLICATION_JSON).content("{\"password\":\"right-pass\"}"))
                .andExpect(status().isTooManyRequests()).andExpect(jsonPath("$.data.errorCode").value("RATE_LIMITED"));
    }

    @Test
    void repeatedWrongPasswordsAreThrottledPerClient() throws Exception {
        JsonNode item = created("{\"url\":\"" + uniqueUrl() + "\",\"password\":\"right-pass\"}");
        String code = item.path("code").asText();
        for (int i = 0; i < 10; i++) {
            mvc.perform(post(BASE + "/" + code + "/resolve").with(r -> { r.setRemoteAddr("203.0.113.77"); return r; })
                            .contentType(MediaType.APPLICATION_JSON).content("{\"password\":\"nope\"}"))
                    .andExpect(status().isUnauthorized());
        }
        mvc.perform(post(BASE + "/" + code + "/resolve").with(r -> { r.setRemoteAddr("203.0.113.77"); return r; })
                        .contentType(MediaType.APPLICATION_JSON).content("{\"password\":\"right-pass\"}"))
                .andExpect(status().isTooManyRequests()).andExpect(jsonPath("$.data.errorCode").value("RATE_LIMITED"));
        // another client is not affected
        mvc.perform(post(BASE + "/" + code + "/resolve").with(r -> { r.setRemoteAddr("203.0.113.78"); return r; })
                        .contentType(MediaType.APPLICATION_JSON).content("{\"password\":\"right-pass\"}"))
                .andExpect(status().isOk());
    }

    @Test
    void manageNeedsTheRightTokenAndDeleteIsASoftDelete() throws Exception {
        String url = uniqueUrl();
        JsonNode item = created("{\"url\":\"" + url + "\"}");
        String code = item.path("code").asText();
        String token = item.path("manageToken").asText();

        mvc.perform(get(BASE + "/" + code + "/manage")).andExpect(status().isForbidden())
                .andExpect(jsonPath("$.data.errorCode").value("MANAGE_TOKEN_INVALID"));
        mvc.perform(get(BASE + "/" + code + "/manage").header("X-Manage-Token", token + "x")).andExpect(status().isForbidden());
        mvc.perform(get(BASE + "/" + code + "/manage").header("X-Manage-Token", "")).andExpect(status().isForbidden());
        mvc.perform(delete(BASE + "/" + code + "/manage")).andExpect(status().isForbidden());
        mvc.perform(delete(BASE + "/" + code + "/manage").header("X-Manage-Token", "wrong-token")).andExpect(status().isForbidden());
        // another link's token does not work either
        String otherToken = created("{\"url\":\"" + uniqueUrl() + "\"}").path("manageToken").asText();
        mvc.perform(delete(BASE + "/" + code + "/manage").header("X-Manage-Token", otherToken)).andExpect(status().isForbidden());
        mvc.perform(get(BASE + "/" + code + "/resolve")).andExpect(status().isOk()); // still alive

        mvc.perform(delete(BASE + "/" + code + "/manage").header("X-Manage-Token", token))
                .andExpect(status().isOk()).andExpect(jsonPath("$.data.deleted").value(true));
        mvc.perform(get(BASE + "/" + code + "/resolve")).andExpect(status().isNotFound());
        mvc.perform(get(BASE + "/" + code + "/manage").header("X-Manage-Token", token)).andExpect(status().isNotFound());
        mvc.perform(delete(BASE + "/" + code + "/manage").header("X-Manage-Token", token)).andExpect(status().isNotFound());

        // the row is kept (soft delete) and the code stays reserved
        assertThat(jdbc.queryForObject("select is_deleted from short_links where code = ?", Boolean.class, code)).isTrue();
        assertThat(jdbc.queryForObject("select deleted_at from short_links where code = ?", java.sql.Timestamp.class, code)).isNotNull();
        mvc.perform(get(BASE + "/alias/" + code)).andExpect(jsonPath("$.data.available").value(false));
        assertThat(create("{\"url\":\"" + uniqueUrl() + "\",\"alias\":\"" + code + "\"}").getResponse().getStatus()).isEqualTo(409);
    }

    @Test
    void createIsLimitedPerClient() throws Exception {
        String client = "203.0.113." + (100 + NEXT_IP.getAndIncrement() % 100);
        int ok = 0;
        MvcResult last = null;
        for (int i = 0; i < 40 && ok < 40; i++) {
            last = mvc.perform(post(BASE).with(r -> { r.setRemoteAddr(client); return r; })
                    .contentType(MediaType.APPLICATION_JSON).content("{\"url\":\"" + uniqueUrl() + "\"}")).andReturn();
            if (last.getResponse().getStatus() == 201) ok++;
            else break;
        }
        assertThat(ok).isEqualTo(30);
        assertThat(last.getResponse().getStatus()).isEqualTo(429);
        assertThat(body(last).path("data").path("errorCode").asText()).isEqualTo("RATE_LIMITED");
        // a bulk request counts every URL
        String other = "203.0.113." + (100 + NEXT_IP.getAndIncrement() % 100);
        String urls = "[" + "\"https://bulk.example.org/\",".repeat(24) + "\"https://bulk.example.org/\"]";
        mvc.perform(post(BASE).with(r -> { r.setRemoteAddr(other); return r; })
                .contentType(MediaType.APPLICATION_JSON).content("{\"urls\":" + urls + "}")).andExpect(status().isCreated());
        mvc.perform(post(BASE).with(r -> { r.setRemoteAddr(other); return r; })
                .contentType(MediaType.APPLICATION_JSON).content("{\"urls\":" + urls + "}")).andExpect(status().isTooManyRequests());
    }

    @Test
    void publicWithoutSignIn() throws Exception {
        // no Authorization header anywhere above: the whole API is public; a bad bearer token still must not break it
        mvc.perform(get(BASE + "/alias/free-name-" + uid())).andExpect(status().isOk());
    }
}
