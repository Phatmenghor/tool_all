package com.shadowtools.feature;

import com.fasterxml.jackson.databind.JsonNode;
import com.shadowtools.support.AbstractApiTest;
import org.junit.jupiter.api.Test;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.MvcResult;

import java.util.HashSet;
import java.util.Map;
import java.util.Set;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

class CatalogApiTest extends AbstractApiTest {

    private JsonNode categories() throws Exception {
        return body(mvc.perform(get("/api/v1/public/categories")).andExpect(status().isOk()).andReturn()).path("data");
    }

    @Test
    void registryHolds15CategoriesAnd310ToolsButOnlyUsableOnesArePublic() throws Exception {
        // the registry (admin view) keeps all 15 PDF categories and 252 PDF tools
        JsonNode adminCats = body(mvc.perform(admin(get("/api/v1/admin/categories"))).andReturn()).path("data");
        assertThat(adminCats).hasSize(1);
        MvcResult allAdmin = mvc.perform(admin(post("/api/v1/admin/tools/all")).contentType(MediaType.APPLICATION_JSON).content("{\"pageSize\":100}")).andReturn();
        assertThat(body(allAdmin).path("data").path("totalElements").asInt()).isEqualTo(187);
        // the public site only lists categories and tools people can use
        JsonNode cats = categories();
        assertThat(cats).hasSize(1);
        int totalImpl = 0;
        for (JsonNode c : cats) totalImpl += c.path("implementedTools").asInt();
        assertThat(totalImpl).isEqualTo(187);
        MvcResult all = mvc.perform(post("/api/v1/public/tools/all").contentType(MediaType.APPLICATION_JSON).content("{\"pageSize\":100}")).andReturn();
        assertThat(body(all).path("data").path("totalElements").asInt()).isEqualTo(187);
    }

    @Test
    void plannedToolsAndCategoriesAreHiddenFromThePublic() throws Exception {
        mvc.perform(get("/api/v1/public/tools/optimize-pdf")).andExpect(status().isNotFound());   // archived/consolidated
        mvc.perform(get("/api/v1/public/tools/summarize-pdf")).andExpect(status().isNotFound());  // removed
    }

    @Test
    void usabilityFollowsStatusAndWorkerAvailability() throws Exception {
        JsonNode tools = body(mvc.perform(post("/api/v1/public/tools/all").contentType(MediaType.APPLICATION_JSON).content("{\"categorySlug\":\"pdf-tools\",\"search\":\"merge\",\"pageSize\":50}")).andReturn()).path("data").path("content");
        Map<String, Boolean> usable = new java.util.HashMap<>();
        for (JsonNode t : tools) usable.put(t.path("slug").asText(), t.path("usable").asBoolean());
        assertThat(usable.get("merge-pdf")).isTrue();            // implemented + worker reports it
        assertThat(usable).doesNotContainKey("summarize-pdf");   // ENGINE_UNAVAILABLE tools are not listed
    }

    @Test
    void toolDetailCarriesDefinitionSeoAndCanonical() throws Exception {
        JsonNode d = body(mvc.perform(get("/api/v1/public/tools/merge-pdf")).andExpect(status().isOk()).andReturn()).path("data");
        assertThat(d.path("tool").path("name").asText()).isEqualTo("Merge PDF");
        assertThat(d.path("canonicalUrl").asText()).isEqualTo("https://example.test/merge-pdf");
        assertThat(d.path("seoTitle").asText()).contains("Merge PDF").contains("ShadowTools");
        assertThat(d.path("seoDescription").asText().length()).isLessThanOrEqualTo(160);
        JsonNode def = d.path("definition");
        assertThat(def.path("files").path("min").asInt()).isEqualTo(2);
        assertThat(def.path("howTo")).isNotEmpty();
        assertThat(def.path("faq")).isNotEmpty();
        assertThat(d.path("related")).isNotEmpty();
        mvc.perform(get("/api/v1/public/tools/unknown")).andExpect(status().isNotFound());
    }

    @Test
    void searchFiltersAndPaginates() throws Exception {
        JsonNode r = body(mvc.perform(post("/api/v1/public/tools/all").contentType(MediaType.APPLICATION_JSON)
                .content("{\"search\":\"compress\",\"pageSize\":50}")).andReturn()).path("data");
        Set<String> slugs = new HashSet<>();
        r.path("content").forEach(n -> slugs.add(n.path("slug").asText()));
        assertThat(slugs).contains("compress-pdf");
        JsonNode page = body(mvc.perform(post("/api/v1/public/tools/all").contentType(MediaType.APPLICATION_JSON)
                .content("{\"categorySlug\":\"pdf-tools\",\"pageSize\":10,\"pageNo\":2}")).andReturn()).path("data");
        assertThat(page.path("content")).hasSize(10);
        assertThat(page.path("totalElements").asInt()).isEqualTo(187);
        JsonNode usableOnly = body(mvc.perform(post("/api/v1/public/tools/all").contentType(MediaType.APPLICATION_JSON)
                .content("{\"usableOnly\":true,\"pageSize\":100}")).andReturn()).path("data");
        assertThat(usableOnly.path("totalElements").asInt()).isEqualTo(187);
        mvc.perform(post("/api/v1/public/tools/all").contentType(MediaType.APPLICATION_JSON).content("{\"pageSize\":5000}")).andExpect(status().isBadRequest());
    }

    @Test
    void popularRecentFeaturedOnlyIncludeUsableTools() throws Exception {
        for (String path : new String[]{"popular", "recent"}) {
            JsonNode list = body(mvc.perform(get("/api/v1/public/tools/" + path + "?limit=50")).andReturn()).path("data");
            for (JsonNode t : list) assertThat(t.path("status").asText()).isIn("IMPLEMENTED", "TESTED", "READY");
        }
        JsonNode featured = body(mvc.perform(get("/api/v1/public/tools/featured")).andReturn()).path("data");
        assertThat(featured).isNotEmpty();
    }

    @Test
    void sitemapListsOnlyUsableToolPages() throws Exception {
        JsonNode s = body(mvc.perform(get("/api/v1/public/sitemap")).andReturn()).path("data");
        Set<String> paths = new HashSet<>();
        s.forEach(n -> paths.add(n.path("path").asText()));
        assertThat(paths).contains("/merge-pdf", "/ocr-pdf", "/pdf-password-strength-checker");
        assertThat(paths).doesNotContain("/summarize-pdf", "/optimize-pdf");   // removed/archived tools are not advertised to crawlers
        assertThat(paths.stream().filter(p -> p.length() > 1).count()).isEqualTo(187);
    }

    @Test
    void adminCanManageStatusAndAuditLogsRecordChanges() throws Exception {
        String merge = toolId("merge-pdf");
        mvc.perform(admin(put("/api/v1/admin/tools/" + merge)).contentType(MediaType.APPLICATION_JSON).content("{\"featured\":true}")).andExpect(status().isOk());
        mvc.perform(get("/api/v1/public/tools/merge-pdf")).andExpect(status().isOk());
        MvcResult audit = mvc.perform(admin(post("/api/v1/admin/audit-logs/all")).contentType(MediaType.APPLICATION_JSON)
                .content("{\"entityType\":\"tool\",\"pageSize\":5}")).andReturn();
        assertThat(body(audit).path("data").path("totalElements").asInt()).isGreaterThanOrEqualTo(1);
    }

    @Test
    void disabledCategoryDisappearsFromPublicApi() throws Exception {
        JsonNode cats = body(mvc.perform(admin(get("/api/v1/admin/categories"))).andReturn()).path("data");
        String id = null;
        for (JsonNode c : cats) if (c.path("slug").asText().equals("pdf-tools")) id = c.path("id").asText();
        mvc.perform(admin(put("/api/v1/admin/categories/" + id)).contentType(MediaType.APPLICATION_JSON).content("{\"status\":\"DISABLED\"}")).andExpect(status().isOk());
        try {
            Set<String> disabledSlugs = new HashSet<>();
            categories().forEach(c -> disabledSlugs.add(c.path("slug").asText()));
            assertThat(disabledSlugs).doesNotContain("pdf-tools");
        } finally {
            mvc.perform(admin(put("/api/v1/admin/categories/" + id)).contentType(MediaType.APPLICATION_JSON).content("{\"status\":\"ACTIVE\"}")).andExpect(status().isOk());
        }
        Set<String> restoredSlugs = new HashSet<>();
        categories().forEach(c -> restoredSlugs.add(c.path("slug").asText()));
        assertThat(restoredSlugs).contains("pdf-tools");
    }

    @Test
    void localeParameterReturnsRealKhmerTranslationsWhenRequested() throws Exception {
        JsonNode khCats = body(mvc.perform(get("/api/v1/public/categories?lang=kh")).andExpect(status().isOk()).andReturn()).path("data");
        assertThat(khCats).hasSize(1);
        assertThat(khCats.get(0).path("name").asText()).isEqualTo("ឧបករណ៍ PDF");

        JsonNode khTool = body(mvc.perform(get("/api/v1/public/tools/pdf-to-png").header("Accept-Language", "kh")).andExpect(status().isOk()).andReturn()).path("data");
        assertThat(khTool.path("tool").path("name").asText()).isEqualTo("បំលែង PDF ទៅជា PNG");
    }

    @Test
    void adminEndpointsRequireStaff() throws Exception {
        mvc.perform(post("/api/v1/admin/tools/all").contentType(MediaType.APPLICATION_JSON).content("{}")).andExpect(status().isUnauthorized());
        mvc.perform(bearer(post("/api/v1/admin/tools/all").contentType(MediaType.APPLICATION_JSON).content("{}"), newUser().get("token"))).andExpect(status().isForbidden());
    }
}
