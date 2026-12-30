package com.shadowtools.feature;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.shadowtools.support.AbstractApiTest;
import java.util.Map;
import org.junit.jupiter.api.Test;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.MvcResult;

/** Regressions from the backend and database review. */
class BackendRegressionApiTest extends AbstractApiTest {

    private MvcResult send(String path, Object body) throws Exception {
        return mvc.perform(post(path).contentType(MediaType.APPLICATION_JSON)
                        .content(json.writeValueAsString(body)))
                .andReturn();
    }

    @Test
    void defaultNodeOrderKeepsToolsThatHaveNoGroup() throws Exception {
        var row = jdbc.queryForMap("""
                select s.slug as sub, c.slug as top, count(*) as tools
                from tool_definitions t
                join tool_categories s on s.id = t.subcategory_id
                join tool_categories c on c.id = t.category_id
                where t.group_id is null and t.is_deleted = false and t.active = true and t.enabled = true
                  and t.published = true and t.archived = false and t.status in ('IMPLEMENTED','TESTED','READY')
                group by s.slug, c.slug order by count(*) desc limit 1
                """);
        var path = java.util.List.of(row.get("top"), row.get("sub"));
        var bySort = body(send("/api/v1/public/categories/node", Map.of("path", path)))
                .path("data").path("tools");
        var byName = body(send("/api/v1/public/categories/node", Map.of("path", path, "sortBy", "name")))
                .path("data").path("tools");

        assertThat(bySort.path("totalElements").asLong()).isPositive()
                .isEqualTo(byName.path("totalElements").asLong());
        assertThat(bySort.path("content")).isNotEmpty();
    }

    @Test
    void customersCannotReadOperationalMetrics() throws Exception {
        String customer = newUser().get("token");

        mvc.perform(bearer(get("/actuator/metrics"), customer)).andExpect(status().isForbidden());
        mvc.perform(admin(get("/actuator/metrics"))).andExpect(result ->
                assertThat(result.getResponse().getStatus()).isNotIn(401, 403));
        mvc.perform(get("/actuator/health/liveness")).andExpect(result ->
                assertThat(result.getResponse().getStatus()).isNotIn(401, 403));
    }

    @Test
    void anUnpublishedToolCannotBeFavouritedById() throws Exception {
        String customer = newUser().get("token");
        var tool = jdbc.queryForMap(
                "select id, slug from tool_definitions where published = true and is_deleted = false limit 1");
        jdbc.update("update tool_definitions set published = false where id = ?", tool.get("id"));
        try {
            mvc.perform(bearer(put("/api/v1/account/favorites/" + tool.get("id")), customer))
                    .andExpect(status().isNotFound());
        } finally {
            jdbc.update("update tool_definitions set published = true where id = ?", tool.get("id"));
        }
    }

    @Test
    void passwordLongerThanBcryptAllowsIsRefusedNotAServerError() throws Exception {
        // 30 Khmer characters pass the 100-character limit but are 90 bytes; BCrypt accepts 72.
        var result = send("/api/v1/auth/register", Map.of(
                "email", "long-" + java.util.UUID.randomUUID() + "@test.local",
                "fullName", "Long Password",
                "password", "ក".repeat(30)));

        assertThat(result.getResponse().getStatus()).isEqualTo(400);
        // Signing in with such a value is just a wrong password, never a crash.
        assertThat(send("/api/v1/auth/login", Map.of("email", ADMIN_EMAIL, "password", "ក".repeat(30)))
                .getResponse().getStatus()).isEqualTo(401);
    }

    @Test
    void anAddressIsOneAccountInAnyLetterCase() throws Exception {
        String id = uid();
        var body = Map.of("email", "Case.User-" + id + "@Test.Local", "fullName", "Case User",
                "password", "UserPass123!");
        var created = send("/api/v1/auth/register", body);
        assertThat(created.getResponse().getStatus()).isBetween(200, 201);
        String stored = "case.user-" + id + "@test.local";
        assertThat(jdbc.queryForObject("select email from users where lower(email) = ?", String.class, stored))
                .isEqualTo(stored);

        var again = send("/api/v1/auth/register", Map.of("email", stored.toUpperCase(java.util.Locale.ROOT),
                "fullName", "Other", "password", "UserPass123!"));
        assertThat(again.getResponse().getStatus()).isEqualTo(409);
        assertThat(login("CASE.user-" + id + "@test.LOCAL", "UserPass123!")).isNotBlank();
        org.assertj.core.api.Assertions.assertThatThrownBy(() -> jdbc.update(
                        "update users set email = ? where email = ?", "Case.User-" + id + "@test.local", stored))
                .isInstanceOf(org.springframework.dao.DataIntegrityViolationException.class);
    }
}
