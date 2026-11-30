package com.shadowtools.feature;

import com.fasterxml.jackson.databind.JsonNode;
import com.shadowtools.support.AbstractApiTest;
import org.junit.jupiter.api.Test;
import org.springframework.http.MediaType;

import java.util.Map;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

class AccountContentApiTest extends AbstractApiTest {

    @Test
    void favoritesAreIdempotentAndPerUser() throws Exception {
        var u = newUser();
        var other = newUser();
        String id = toolId("merge-pdf");
        for (int i = 0; i < 2; i++) mvc.perform(bearer(put("/api/v1/account/favorites/" + id), u.get("token"))).andExpect(status().isOk());
        JsonNode mine = body(mvc.perform(bearer(get("/api/v1/account/favorites"), u.get("token"))).andReturn()).path("data");
        assertThat(mine).hasSize(1);
        assertThat(mine.get(0).path("slug").asText()).isEqualTo("merge-pdf");
        assertThat(body(mvc.perform(bearer(get("/api/v1/account/favorites"), other.get("token"))).andReturn()).path("data")).isEmpty();
        mvc.perform(bearer(delete("/api/v1/account/favorites/" + id), u.get("token"))).andExpect(status().isOk());
        assertThat(body(mvc.perform(bearer(get("/api/v1/account/favorites"), u.get("token"))).andReturn()).path("data")).isEmpty();
        mvc.perform(get("/api/v1/account/favorites")).andExpect(status().isUnauthorized());
        mvc.perform(bearer(put("/api/v1/account/favorites/" + java.util.UUID.randomUUID()), u.get("token"))).andExpect(status().isNotFound());
    }

    @Test
    void plansAreListedAndCheckoutIsHonestlyUnavailable() throws Exception {
        JsonNode plans = body(mvc.perform(get("/api/v1/public/plans")).andReturn()).path("data");
        assertThat(plans).hasSize(3);
        assertThat(plans.get(0).path("code").asText()).isEqualTo("FREE");
        assertThat(plans.get(1).path("maxFileMb").asInt()).isEqualTo(100);
        var u = newUser();
        mvc.perform(bearer(post("/api/v1/account/subscription/checkout").contentType(MediaType.APPLICATION_JSON).content("{\"plan\":\"PRO\"}"), u.get("token")))
                .andExpect(status().isNotImplemented()).andExpect(jsonPath("$.data.errorCode").value("PAYMENT_PROVIDER_NOT_CONFIGURED"));
        JsonNode sub = body(mvc.perform(bearer(get("/api/v1/account/subscription"), u.get("token"))).andReturn()).path("data");
        assertThat(sub.path("plan").path("code").asText()).isEqualTo("FREE");
        assertThat(sub.path("paymentsAvailable").asBoolean()).isFalse();
        mvc.perform(bearer(post("/api/v1/account/billing/all").contentType(MediaType.APPLICATION_JSON).content("{}"), u.get("token"))).andExpect(status().isOk());
    }

    @Test
    void onlyAdminsEditPlansAndGrantSubscriptions() throws Exception {
        var u = newUser();
        mvc.perform(bearer(put("/api/v1/admin/plans/PRO").contentType(MediaType.APPLICATION_JSON).content("{\"jobsPerDay\":5}"), u.get("token"))).andExpect(status().isForbidden());
        mvc.perform(admin(put("/api/v1/admin/plans/PRO")).contentType(MediaType.APPLICATION_JSON).content("{\"jobsPerDay\":0}")).andExpect(status().isBadRequest());
        mvc.perform(admin(post("/api/v1/admin/subscriptions/grant")).contentType(MediaType.APPLICATION_JSON)
                .content(json.writeValueAsString(Map.of("userId", u.get("id"), "plan", "BUSINESS", "months", 2)))).andExpect(status().isOk());
        JsonNode sub = body(mvc.perform(bearer(get("/api/v1/account/subscription"), u.get("token"))).andReturn()).path("data");
        assertThat(sub.path("plan").path("code").asText()).isEqualTo("BUSINESS");
        assertThat(sub.path("subscription").path("provider").asText()).isEqualTo("MANUAL");
    }

    @Test
    void blogDraftsAreHiddenUntilPublished() throws Exception {
        String title = "How to merge PDFs " + uid();
        JsonNode created = body(mvc.perform(admin(post("/api/v1/admin/blog")).contentType(MediaType.APPLICATION_JSON)
                .content(json.writeValueAsString(Map.of("title", title, "summary", "s", "body", "Body text", "status", "DRAFT", "relatedToolSlugs", "merge-pdf"))))
                .andExpect(status().isCreated()).andReturn()).path("data");
        String slug = created.path("slug").asText();
        mvc.perform(get("/api/v1/public/blog/" + slug)).andExpect(status().isNotFound());
        mvc.perform(admin(put("/api/v1/admin/blog/" + created.path("id").asText())).contentType(MediaType.APPLICATION_JSON)
                .content(json.writeValueAsString(Map.of("title", title, "body", "Body text", "status", "PUBLISHED")))).andExpect(status().isOk());
        mvc.perform(get("/api/v1/public/blog/" + slug)).andExpect(status().isOk()).andExpect(jsonPath("$.data.title").value(title));
        JsonNode list = body(mvc.perform(get("/api/v1/public/blog")).andReturn()).path("data").path("content");
        assertThat(list.findValuesAsText("slug")).contains(slug);
        JsonNode forTool = body(mvc.perform(get("/api/v1/public/blog?tool=merge-pdf")).andReturn()).path("data").path("content");
        assertThat(forTool.findValuesAsText("slug")).contains(slug);
        assertThat(body(mvc.perform(get("/api/v1/public/blog?tool=split-pdf")).andReturn()).path("data").path("content").findValuesAsText("slug")).doesNotContain(slug);
        mvc.perform(admin(post("/api/v1/admin/blog")).contentType(MediaType.APPLICATION_JSON).content("{\"title\":\"x\",\"body\":\"y\",\"status\":\"WEIRD\"}")).andExpect(status().isBadRequest());
        mvc.perform(bearer(post("/api/v1/admin/blog").contentType(MediaType.APPLICATION_JSON).content("{\"title\":\"x\",\"body\":\"y\"}"), newUser().get("token"))).andExpect(status().isForbidden());
    }

    @Test
    void publicSettingsExposeOnlyWhitelistedKeys() throws Exception {
        JsonNode s = body(mvc.perform(get("/api/v1/public/settings")).andReturn()).path("data");
        assertThat(s.has("ads.enabled")).isTrue();
        assertThat(s.size()).isEqualTo(4);
        mvc.perform(admin(put("/api/v1/admin/settings/site.announcement")).contentType(MediaType.APPLICATION_JSON).content("{\"value\":\"Scheduled maintenance Sunday\"}")).andExpect(status().isOk());
        assertThat(body(mvc.perform(get("/api/v1/public/settings")).andReturn()).path("data").path("site.announcement").asText()).isEqualTo("Scheduled maintenance Sunday");
        mvc.perform(admin(put("/api/v1/admin/settings/site.announcement")).contentType(MediaType.APPLICATION_JSON).content("{\"value\":\"\"}")).andExpect(status().isOk());
        mvc.perform(admin(put("/api/v1/admin/settings/nope")).contentType(MediaType.APPLICATION_JSON).content("{\"value\":\"x\"}")).andExpect(status().isNotFound());
    }

    @Test
    void authBasicsStillWork() throws Exception {
        var u = newUser();
        mvc.perform(bearer(get("/api/v1/users/profile"), u.get("token"))).andExpect(status().isOk()).andExpect(jsonPath("$.data.plan").value("FREE"));
        mvc.perform(post("/api/v1/auth/login").contentType(MediaType.APPLICATION_JSON).content("{\"email\":\"admin@test.local\",\"password\":\"bad-password\"}")).andExpect(status().isUnauthorized());
        mvc.perform(admin(get("/actuator/health"))).andExpect(status().isOk());
    }
}
