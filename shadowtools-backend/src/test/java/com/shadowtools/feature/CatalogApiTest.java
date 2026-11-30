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
    void registryHolds15CategoriesAnd310ToolsWithStableCounts() throws Exception {
        JsonNode cats = categories();
        assertThat(cats).hasSize(15);
        int planned = 0;
        for (JsonNode c : cats) planned += c.path("plannedTools").asInt();
        assertThat(planned).isEqualTo(310);
        MvcResult all = mvc.perform(post("/api/v1/public/tools/all").contentType(MediaType.APPLICATION_JSON).content("{\"pageSize\":100}")).andReturn();
        assertThat(body(all).path("data").path("totalElements").asInt()).isEqualTo(310);
        JsonNode pdf = cats.get(0);
        assertThat(pdf.path("slug").asText()).isEqualTo("pdf-tools");
        assertThat(pdf.path("status").asText()).isEqualTo("ACTIVE");
        assertThat(pdf.path("plannedTools").asInt()).isEqualTo(25);
        assertThat(pdf.path("implementedTools").asInt()).isEqualTo(22);   // 25 minus the 3 Office converters that are BLOCKED
        for (int i = 1; i < 15; i++) {
            assertThat(cats.get(i).path("status").asText()).isEqualTo("PLANNED");
            assertThat(cats.get(i).path("implementedTools").asInt()).isZero();
        }
    }

    @Test
    void categoryPageListsToolsAndRelatedCategories() throws Exception {
        JsonNode d = body(mvc.perform(get("/api/v1/public/categories/pdf-tools")).andExpect(status().isOk()).andReturn()).path("data");
        assertThat(d.path("tools")).hasSize(25);
        assertThat(d.path("relatedCategories")).hasSize(4);
        assertThat(d.path("category").path("introContent").asText()).contains("PDF");
        mvc.perform(get("/api/v1/public/categories/nope")).andExpect(status().isNotFound());
    }

    @Test
    void plannedToolsAreVisibleButNeverUsable() throws Exception {
        JsonNode d = body(mvc.perform(get("/api/v1/public/categories/image-tools")).andReturn()).path("data");
        assertThat(d.path("tools")).hasSize(25);
        for (JsonNode t : d.path("tools")) {
            assertThat(t.path("status").asText()).isEqualTo("PLANNED");
            assertThat(t.path("usable").asBoolean()).isFalse();
        }
    }

    @Test
    void usabilityFollowsStatusAndWorkerAvailability() throws Exception {
        JsonNode tools = body(mvc.perform(get("/api/v1/public/categories/pdf-tools")).andReturn()).path("data").path("tools");
        Map<String, Boolean> usable = new java.util.HashMap<>();
        for (JsonNode t : tools) usable.put(t.path("slug").asText(), t.path("usable").asBoolean());
        assertThat(usable.get("merge-pdf")).isTrue();            // implemented + worker reports it
        assertThat(usable.get("word-to-pdf")).isFalse();         // BLOCKED + worker says unavailable
        assertThat(usable.get("sign-pdf")).isFalse();            // implemented in catalog but the stub worker does not report it => not usable
    }

    @Test
    void toolDetailCarriesDefinitionSeoAndCanonical() throws Exception {
        JsonNode d = body(mvc.perform(get("/api/v1/public/tools/pdf-tools/merge-pdf")).andExpect(status().isOk()).andReturn()).path("data");
        assertThat(d.path("tool").path("name").asText()).isEqualTo("Merge PDF");
        assertThat(d.path("canonicalUrl").asText()).isEqualTo("https://example.test/tools/pdf-tools/merge-pdf");
        assertThat(d.path("seoTitle").asText()).contains("Merge PDF").contains("ShadowTools");
        assertThat(d.path("seoDescription").asText().length()).isLessThanOrEqualTo(160);
        JsonNode def = d.path("definition");
        assertThat(def.path("files").path("min").asInt()).isEqualTo(2);
        assertThat(def.path("howTo")).isNotEmpty();
        assertThat(def.path("faq")).isNotEmpty();
        assertThat(d.path("related")).isNotEmpty();
        mvc.perform(get("/api/v1/public/tools/pdf-tools/unknown")).andExpect(status().isNotFound());
        mvc.perform(get("/api/v1/public/tools/image-tools/merge-pdf")).andExpect(status().isNotFound());   // wrong category
    }

    @Test
    void searchFiltersAndPaginates() throws Exception {
        JsonNode r = body(mvc.perform(post("/api/v1/public/tools/all").contentType(MediaType.APPLICATION_JSON)
                .content("{\"search\":\"compress\",\"pageSize\":50}")).andReturn()).path("data");
        Set<String> slugs = new HashSet<>();
        r.path("content").forEach(n -> slugs.add(n.path("slug").asText()));
        assertThat(slugs).contains("compress-pdf");
        JsonNode page = body(mvc.perform(post("/api/v1/public/tools/all").contentType(MediaType.APPLICATION_JSON)
                .content("{\"categorySlug\":\"pdf-tools\",\"pageSize\":10,\"pageNo\":3}")).andReturn()).path("data");
        assertThat(page.path("content")).hasSize(5);
        assertThat(page.path("totalElements").asInt()).isEqualTo(25);
        JsonNode usableOnly = body(mvc.perform(post("/api/v1/public/tools/all").contentType(MediaType.APPLICATION_JSON)
                .content("{\"usableOnly\":true,\"pageSize\":100}")).andReturn()).path("data");
        assertThat(usableOnly.path("totalElements").asInt()).isEqualTo(22);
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
    void sitemapListsCategoriesAndOnlyUsableToolPages() throws Exception {
        JsonNode s = body(mvc.perform(get("/api/v1/public/sitemap")).andReturn()).path("data");
        Set<String> paths = new HashSet<>();
        s.forEach(n -> paths.add(n.path("path").asText()));
        assertThat(paths).contains("/categories/pdf-tools", "/categories/image-tools", "/tools/pdf-tools/merge-pdf");
        assertThat(paths).doesNotContain("/tools/image-tools/compress-image");   // planned tools are not advertised to crawlers
        assertThat(paths.stream().filter(p -> p.startsWith("/tools/pdf-tools/")).count()).isEqualTo(22);
        assertThat(paths.stream().filter(p -> p.startsWith("/categories/")).count()).isEqualTo(15);
    }

    @Test
    void adminCanManageStatusButCannotFakeAnImplementation() throws Exception {
        String planned = toolId("compress-image");
        mvc.perform(admin(put("/api/v1/admin/tools/" + planned)).contentType(MediaType.APPLICATION_JSON).content("{\"status\":\"READY\"}"))
                .andExpect(status().isUnprocessableEntity());
        String merge = toolId("merge-pdf");
        mvc.perform(admin(put("/api/v1/admin/tools/" + merge)).contentType(MediaType.APPLICATION_JSON).content("{\"active\":false}")).andExpect(status().isOk());
        mvc.perform(get("/api/v1/public/tools/pdf-tools/merge-pdf")).andExpect(status().isNotFound());
        mvc.perform(admin(put("/api/v1/admin/tools/" + merge)).contentType(MediaType.APPLICATION_JSON).content("{\"active\":true,\"featured\":true}")).andExpect(status().isOk());
        mvc.perform(get("/api/v1/public/tools/pdf-tools/merge-pdf")).andExpect(status().isOk());
        MvcResult audit = mvc.perform(admin(post("/api/v1/admin/audit-logs/all")).contentType(MediaType.APPLICATION_JSON)
                .content("{\"entityType\":\"tool\",\"pageSize\":5}")).andReturn();
        assertThat(body(audit).path("data").path("totalElements").asInt()).isGreaterThanOrEqualTo(2);
    }

    @Test
    void disabledCategoryDisappearsFromPublicApi() throws Exception {
        JsonNode cats = body(mvc.perform(admin(get("/api/v1/admin/categories"))).andReturn()).path("data");
        String id = null;
        for (JsonNode c : cats) if (c.path("slug").asText().equals("color-design-tools")) id = c.path("id").asText();
        mvc.perform(admin(put("/api/v1/admin/categories/" + id)).contentType(MediaType.APPLICATION_JSON).content("{\"status\":\"DISABLED\"}")).andExpect(status().isOk());
        assertThat(categories()).hasSize(14);
        mvc.perform(get("/api/v1/public/categories/color-design-tools")).andExpect(status().isNotFound());
        mvc.perform(admin(put("/api/v1/admin/categories/" + id)).contentType(MediaType.APPLICATION_JSON).content("{\"status\":\"PLANNED\"}")).andExpect(status().isOk());
        assertThat(categories()).hasSize(15);
    }

    @Test
    void adminEndpointsRequireStaff() throws Exception {
        mvc.perform(post("/api/v1/admin/tools/all").contentType(MediaType.APPLICATION_JSON).content("{}")).andExpect(status().isUnauthorized());
        mvc.perform(bearer(post("/api/v1/admin/tools/all").contentType(MediaType.APPLICATION_JSON).content("{}"), newUser().get("token"))).andExpect(status().isForbidden());
    }
}
