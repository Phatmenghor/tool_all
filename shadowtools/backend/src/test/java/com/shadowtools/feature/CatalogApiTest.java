package com.shadowtools.feature;

import com.fasterxml.jackson.databind.JsonNode;
import com.shadowtools.support.AbstractApiTest;
import org.junit.jupiter.api.Test;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.MvcResult;

import java.util.HashMap;
import java.util.HashSet;
import java.util.Map;
import java.util.Set;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

class CatalogApiTest extends AbstractApiTest {

    private JsonNode categories() throws Exception {
        return body(mvc.perform(get("/api/v1/public/categories"))
                        .andExpect(status().isOk())
                        .andReturn())
                .path("data");
    }

    @Test
    void registryHoldsCuratedCategoriesAndToolsAllUsableOnPublic() throws Exception {
        JsonNode adminCats =
                body(mvc.perform(admin(get("/api/v1/admin/categories"))).andReturn()).path("data");
        assertThat(adminCats).hasSize(16);
        MvcResult allAdmin =
                mvc.perform(
                                admin(post("/api/v1/admin/tools/all"))
                                        .contentType(MediaType.APPLICATION_JSON)
                                        .content("{\"pageSize\":100}"))
                        .andReturn();
        assertThat(body(allAdmin).path("data").path("totalElements").asInt()).isEqualTo(292);
        // the public site lists the 16 curated categories and 292 ready tools
        JsonNode cats = categories();
        assertThat(cats).hasSize(16);
        int totalImpl = 0;
        for (JsonNode c : cats) totalImpl += c.path("implementedTools").asInt();
        assertThat(totalImpl).isEqualTo(292);
        MvcResult all =
                mvc.perform(
                                post("/api/v1/public/tools/all")
                                        .contentType(MediaType.APPLICATION_JSON)
                                        .content("{\"pageSize\":100}"))
                        .andReturn();
        assertThat(body(all).path("data").path("totalElements").asInt()).isEqualTo(292);
    }

    @Test
    void imageToolsCategoryIsActiveWithCuratedToolsAndKhmerCopy() throws Exception {
        JsonNode cats = categories();
        JsonNode image = null;
        for (JsonNode c : cats) if (c.path("slug").asText().equals("image-tools")) image = c;
        assertThat(image).isNotNull();
        assertThat(image.path("name").asText()).isEqualTo("Image Tools");
        assertThat(image.path("implementedTools").asInt()).isEqualTo(16);

        JsonNode list =
                body(mvc.perform(
                                        post("/api/v1/public/tools/all")
                                                .contentType(MediaType.APPLICATION_JSON)
                                                .content(
                                                        "{\"categorySlug\":\"image-tools\",\"pageSize\":100}"))
                                .andReturn())
                        .path("data");
        assertThat(list.path("totalElements").asInt()).isEqualTo(16);
        Set<String> slugs = new HashSet<>();
        list.path("content").forEach(n -> slugs.add(n.path("slug").asText()));
        assertThat(slugs)
                .contains(
                        "jpg-to-png",
                        "heic-to-jpg",
                        "svg-to-png",
                        "compress-image",
                        "resize-image",
                        "crop-image",
                        "image-editor",
                        "watermark-image",
                        "image-collage-maker",
                        "strip-image-metadata");
        assertThat(slugs).doesNotContain("merge-pdf", "blur-image", "split-image-grid");

        JsonNode d =
                body(mvc.perform(get("/api/v1/public/tools/resize-image"))
                                .andExpect(status().isOk())
                                .andReturn())
                        .path("data");
        assertThat(d.path("tool").path("name").asText()).isEqualTo("Resize Image");
        assertThat(d.path("definition").path("files").path("max").asInt()).isEqualTo(20);
        assertThat(d.path("definition").path("options")).isNotEmpty();
        assertThat(d.path("canonicalUrl").asText()).isEqualTo("https://example.test/resize-image");

        JsonNode cropDetail =
                body(mvc.perform(get("/api/v1/public/tools/crop-image"))
                                .andExpect(status().isOk())
                                .andReturn())
                        .path("data");
        assertThat(cropDetail.path("definition").path("files").path("min").asInt()).isEqualTo(1);
        assertThat(cropDetail.path("definition").path("files").path("max").asInt()).isEqualTo(20);

        JsonNode khTool =
                body(mvc.perform(
                                        get("/api/v1/public/tools/jpg-to-png")
                                                .header("Accept-Language", "kh"))
                                .andExpect(status().isOk())
                                .andReturn())
                        .path("data");
        assertThat(khTool.path("tool").path("name").asText()).isEqualTo("បំលែង JPG ទៅជា PNG");

        // Unified image editor is registered with image-editor engine and client strategy
        JsonNode editor =
                body(mvc.perform(get("/api/v1/public/tools/image-editor"))
                                .andExpect(status().isOk())
                                .andReturn())
                        .path("data");
        assertThat(editor.path("tool").path("strategy").asText()).isEqualTo("CLIENT_SIDE");
        assertThat(editor.path("tool").path("engineCode").asText()).isEqualTo("image-editor");
    }

    @Test
    void plannedToolsAndCategoriesAreHiddenFromThePublic() throws Exception {
        mvc.perform(get("/api/v1/public/tools/optimize-pdf"))
                .andExpect(status().isNotFound()); // archived/consolidated
        mvc.perform(get("/api/v1/public/tools/summarize-pdf"))
                .andExpect(status().isNotFound()); // removed
    }

    @Test
    void usabilityFollowsStatusAndWorkerAvailability() throws Exception {
        JsonNode tools =
                body(mvc.perform(
                                        post("/api/v1/public/tools/all")
                                                .contentType(MediaType.APPLICATION_JSON)
                                                .content(
                                                        "{\"categorySlug\":\"pdf-tools\",\"search\":\"merge\",\"pageSize\":50}"))
                                .andReturn())
                        .path("data")
                        .path("content");
        Map<String, Boolean> usable = new java.util.HashMap<>();
        for (JsonNode t : tools) usable.put(t.path("slug").asText(), t.path("usable").asBoolean());
        assertThat(usable.get("merge-pdf")).isTrue(); // implemented + worker reports it
        assertThat(usable)
                .doesNotContainKey("summarize-pdf"); // ENGINE_UNAVAILABLE tools are not listed
    }

    @Test
    void toolDetailCarriesDefinitionSeoAndCanonical() throws Exception {
        JsonNode d =
                body(mvc.perform(get("/api/v1/public/tools/merge-pdf"))
                                .andExpect(status().isOk())
                                .andReturn())
                        .path("data");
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
        JsonNode r =
                body(mvc.perform(
                                        post("/api/v1/public/tools/all")
                                                .contentType(MediaType.APPLICATION_JSON)
                                                .content(
                                                        "{\"search\":\"compress\",\"pageSize\":50}"))
                                .andReturn())
                        .path("data");
        Set<String> slugs = new HashSet<>();
        r.path("content").forEach(n -> slugs.add(n.path("slug").asText()));
        assertThat(slugs).contains("compress-pdf");
        JsonNode page =
                body(mvc.perform(
                                        post("/api/v1/public/tools/all")
                                                .contentType(MediaType.APPLICATION_JSON)
                                                .content(
                                                        "{\"categorySlug\":\"pdf-tools\",\"pageSize\":10,\"pageNo\":2}"))
                                .andReturn())
                        .path("data");
        assertThat(page.path("content")).hasSize(10);
        assertThat(page.path("totalElements").asInt()).isEqualTo(22);
        JsonNode usableOnly =
                body(mvc.perform(
                                        post("/api/v1/public/tools/all")
                                                .contentType(MediaType.APPLICATION_JSON)
                                                .content("{\"usableOnly\":true,\"pageSize\":100}"))
                                .andReturn())
                        .path("data");
        assertThat(usableOnly.path("totalElements").asInt()).isEqualTo(292);
        mvc.perform(
                        post("/api/v1/public/tools/all")
                                .contentType(MediaType.APPLICATION_JSON)
                                .content("{\"pageSize\":5000}"))
                .andExpect(status().isBadRequest());
    }

    @Test
    void developerToolsCategoryIsActiveWithCuratedTextToolsAndKhmerCopy() throws Exception {
        JsonNode cats = categories();
        JsonNode dev = null;
        for (JsonNode c : cats) if (c.path("slug").asText().equals("developer-tools")) dev = c;
        assertThat(dev).isNotNull();
        assertThat(dev.path("name").asText()).isEqualTo("Developer Tools");
        assertThat(dev.path("implementedTools").asInt()).isEqualTo(24);

        JsonNode list =
                body(mvc.perform(
                                        post("/api/v1/public/tools/all")
                                                .contentType(MediaType.APPLICATION_JSON)
                                                .content(
                                                        "{\"categorySlug\":\"developer-tools\",\"pageSize\":100}"))
                                .andReturn())
                        .path("data");
        assertThat(list.path("totalElements").asInt()).isEqualTo(24);
        Set<String> slugs = new HashSet<>();
        list.path("content").forEach(n -> slugs.add(n.path("slug").asText()));
        assertThat(slugs)
                .contains(
                        "free-api",
                        "jwt-generator",
                        "json-formatter",
                        "yaml-to-json",
                        "base64-encoder",
                        "jwt-decoder",
                        "hash-generator",
                        "uuid-generator",
                        "regex-tester",
                        "cron-expression-parser");
        assertThat(slugs).doesNotContain("merge-pdf", "jpg-to-png");

        // a developer tool takes text, never an uploaded file
        JsonNode detail =
                body(mvc.perform(get("/api/v1/public/tools/json-formatter"))
                                .andExpect(status().isOk())
                                .andReturn())
                        .path("data");
        assertThat(detail.path("tool").path("status").asText()).isEqualTo("READY");
        JsonNode defJson = detail.path("definition");
        assertThat(defJson.path("files").isNull() || defJson.path("files").isMissingNode())
                .isTrue();
        assertThat(defJson.path("options").get(0).path("name").asText()).isEqualTo("input");
        assertThat(defJson.path("output").asText()).isEqualTo("text");

        JsonNode khTool =
                body(mvc.perform(
                                        get("/api/v1/public/tools/json-formatter")
                                                .header("Accept-Language", "kh"))
                                .andExpect(status().isOk())
                                .andReturn())
                        .path("data");
        assertThat(khTool.path("tool").path("name").asText()).isEqualTo("រៀបចំ JSON");
    }

    @Test
    void textToolsCategoryIsActiveWithCuratedTextToolsAndKhmerCopy() throws Exception {
        JsonNode cats = categories();
        JsonNode text = null;
        for (JsonNode c : cats) if (c.path("slug").asText().equals("text-tools")) text = c;
        assertThat(text).isNotNull();
        assertThat(text.path("name").asText()).isEqualTo("Text Tools");
        assertThat(text.path("implementedTools").asInt()).isEqualTo(8);

        JsonNode list =
                body(mvc.perform(
                                        post("/api/v1/public/tools/all")
                                                .contentType(MediaType.APPLICATION_JSON)
                                                .content(
                                                        "{\"categorySlug\":\"text-tools\",\"pageSize\":100}"))
                                .andReturn())
                        .path("data");
        assertThat(list.path("totalElements").asInt()).isEqualTo(8);
        Set<String> slugs = new HashSet<>();
        list.path("content").forEach(n -> slugs.add(n.path("slug").asText()));
        assertThat(slugs)
                .contains(
                        "remove-extra-spaces",
                        "find-and-replace-text",
                        "compare-lists",
                        "extract-emails",
                        "word-frequency-counter");
        assertThat(slugs).doesNotContain("merge-pdf", "jpg-to-png", "json-formatter");

        // a text tool takes text, never an uploaded file
        JsonNode detail =
                body(mvc.perform(get("/api/v1/public/tools/remove-extra-spaces"))
                                .andExpect(status().isOk())
                                .andReturn())
                        .path("data");
        assertThat(detail.path("tool").path("status").asText()).isEqualTo("READY");
        JsonNode defJson = detail.path("definition");
        assertThat(defJson.path("files").isNull() || defJson.path("files").isMissingNode())
                .isTrue();
        assertThat(defJson.path("options").get(0).path("name").asText()).isEqualTo("input");
        assertThat(defJson.path("options").get(0).path("example").asText()).isNotBlank();
        assertThat(defJson.path("output").asText()).isEqualTo("text");

        JsonNode khTool =
                body(mvc.perform(
                                        get("/api/v1/public/tools/remove-extra-spaces")
                                                .header("Accept-Language", "kh"))
                                .andExpect(status().isOk())
                                .andReturn())
                        .path("data");
        assertThat(khTool.path("tool").path("name").asText()).isEqualTo("លុបចន្លោះលើស");
    }

    private static final Set<String> CURATED_PDF =
            Set.of(
                    "pdf-to-word",
                    "pdf-to-excel",
                    "pdf-to-powerpoint",
                    "pdf-to-jpg",
                    "pdf-to-png",
                    "word-to-pdf",
                    "excel-to-pdf",
                    "powerpoint-to-pdf",
                    "jpg-to-pdf",
                    "png-to-pdf",
                    "merge-pdf",
                    "split-pdf",
                    "delete-pdf-pages",
                    "extract-pdf-pages",
                    "rearrange-pdf-pages",
                    "rotate-pdf",
                    "add-page-numbers",
                    "watermark-pdf",
                    "protect-pdf",
                    "unlock-pdf",
                    "compress-pdf",
                    "sign-pdf");

    @Test
    void pdfToolsAreCuratedToTheTwentyTwoFlagshipTools() throws Exception {
        Set<String> slugs = new HashSet<>();
        JsonNode list =
                body(mvc.perform(
                                        post("/api/v1/public/tools/all")
                                                .contentType(MediaType.APPLICATION_JSON)
                                                .content(
                                                        "{\"categorySlug\":\"pdf-tools\",\"pageSize\":50,\"pageNo\":1}"))
                                .andReturn())
                        .path("data");
        assertThat(list.path("totalElements").asInt()).isEqualTo(22);
        list.path("content").forEach(n -> slugs.add(n.path("slug").asText()));
        assertThat(CURATED_PDF).hasSize(22);
        assertThat(slugs).containsExactlyInAnyOrderElementsOf(CURATED_PDF);
        // removed tools are gone, never merely hidden
        for (String gone :
                new String[] {
                    "pdf-to-tiff",
                    "edit-pdf",
                    "flatten-pdf",
                    "ocr-pdf",
                    "pdf-reader",
                    "blur-image",
                    "add-blur"
                }) {
            mvc.perform(get("/api/v1/public/tools/" + gone)).andExpect(status().isNotFound());
        }
        // client-side PDF tools are active and usable directly from client-manifest.json
        for (String clientSlug :
                new String[] {
                    "merge-pdf",
                    "split-pdf",
                    "pdf-to-word",
                    "word-to-pdf",
                    "excel-to-pdf",
                    "compress-pdf",
                    "pdf-to-excel",
                    "pdf-to-powerpoint",
                    "pdf-to-jpg",
                    "pdf-to-png",
                    "jpg-to-pdf",
                    "png-to-pdf",
                    "rotate-pdf",
                    "watermark-pdf",
                    "protect-pdf",
                    "unlock-pdf",
                    "sign-pdf"
                }) {
            JsonNode t =
                    body(mvc.perform(get("/api/v1/public/tools/" + clientSlug))
                                    .andExpect(status().isOk())
                                    .andReturn())
                            .path("data")
                            .path("tool");
            assertThat(t.path("strategy").asText()).isEqualTo("CLIENT_SIDE");
            assertThat(t.path("usable").asBoolean()).isTrue();
        }
        // kept Calculator Tools run client-side and stay usable without the worker
        for (String calcSlug :
                new String[] {
                    "scientific-calculator",
                    "percentage-calculator",
                    "loan-emi-calculator",
                    "mortgage-calculator",
                    "compound-interest-calculator",
                    "discount-calculator",
                    "sales-tax-vat-calculator",
                    "tip-bill-split-calculator",
                    "age-calculator",
                    "bmi-calculator"
                }) {
            JsonNode t =
                    body(mvc.perform(get("/api/v1/public/tools/" + calcSlug))
                                    .andExpect(status().isOk())
                                    .andReturn())
                            .path("data")
                            .path("tool");
            assertThat(t.path("strategy").asText()).as(calcSlug).isEqualTo("CLIENT_SIDE");
            assertThat(t.path("engineCode").asText()).as(calcSlug).isEqualTo(calcSlug);
            assertThat(t.path("usable").asBoolean()).as(calcSlug).isTrue();
        }
        // curated category client tools are CLIENT_SIDE
        for (String clientSlug :
                new String[] {
                    "jpg-to-png",
                    "image-editor",
                    "word-to-txt",
                    "clean-csv-data",
                    "create-zip-archive",
                    "color-picker-inspector",
                    "aes-gcm-text-encryptor"
                }) {
            JsonNode t =
                    body(mvc.perform(get("/api/v1/public/tools/" + clientSlug))
                                    .andExpect(status().isOk())
                                    .andReturn())
                            .path("data")
                            .path("tool");
            assertThat(t.path("strategy").asText()).as(clientSlug).isEqualTo("CLIENT_SIDE");
            assertThat(t.path("usable").asBoolean()).as(clientSlug).isTrue();
        }
        // the one tool that still needs the server
        for (String serverSlug : new String[] {"powerpoint-to-images"}) {
            JsonNode t =
                    body(mvc.perform(get("/api/v1/public/tools/" + serverSlug))
                                    .andExpect(status().isOk())
                                    .andReturn())
                            .path("data")
                            .path("tool");
            assertThat(t.path("strategy").asText()).as(serverSlug).isEqualTo("SERVER_WORKER");
        }
    }

    /**
     * category slug -> {CLIENT_SIDE, SERVER_WORKER} after flagship catalog curation (V45 + V46).
     */
    private static final Map<String, int[]> STRATEGY_BY_CATEGORY =
            Map.ofEntries(
                    Map.entry("pdf-tools", new int[] {22, 0}),
                    Map.entry("image-tools", new int[] {16, 0}),
                    Map.entry("developer-tools", new int[] {23, 1}),
                    Map.entry("video-tools", new int[] {10, 0}),
                    Map.entry("audio-tools", new int[] {8, 0}),
                    Map.entry("text-tools", new int[] {8, 0}),
                    Map.entry("document-office-tools", new int[] {7, 1}),
                    Map.entry("file-archive-tools", new int[] {7, 0}),
                    Map.entry("data-csv-tools", new int[] {6, 0}),
                    Map.entry("qr-barcode-tools", new int[] {6, 0}),
                    Map.entry("calculator-tools", new int[] {10, 0}),
                    Map.entry("unit-conversion-tools", new int[] {8, 0}),
                    Map.entry("date-time-tools", new int[] {5, 0}),
                    Map.entry("color-tools", new int[] {5, 0}),
                    Map.entry("security-privacy-tools", new int[] {5, 0}),
                    Map.entry("json-tools", new int[] {144, 0}));

    @Test
    void everyCategoryHasTheExpectedClientAndServerSplit() throws Exception {
        Map<String, int[]> actual = new HashMap<>();
        int seen = 0;
        for (int page = 1; page <= 10; page++) {
            JsonNode list =
                    body(mvc.perform(
                                            post("/api/v1/public/tools/all")
                                                    .contentType(MediaType.APPLICATION_JSON)
                                                    .content(
                                                            "{\"pageSize\":100,\"pageNo\":"
                                                                    + page
                                                                    + "}"))
                                    .andReturn())
                            .path("data");
            JsonNode content = list.path("content");
            if (content.isEmpty()) break;
            for (JsonNode n : content) {
                int[] c = actual.computeIfAbsent(n.path("categorySlug").asText(), k -> new int[2]);
                String strategy = n.path("strategy").asText();
                if ("CLIENT_SIDE".equals(strategy)) c[0]++;
                else if ("SERVER_API".equals(strategy)) {
                    assertThat(n.path("slug").asText()).isEqualTo("free-api");
                    c[1]++;
                } else if ("SERVER_WORKER".equals(strategy)) c[1]++;
                else
                    throw new AssertionError(
                            n.path("slug").asText() + " has unexpected strategy " + strategy);
                seen++;
            }
        }
        assertThat(seen).isEqualTo(292);
        assertThat(actual.keySet())
                .containsExactlyInAnyOrderElementsOf(STRATEGY_BY_CATEGORY.keySet());
        STRATEGY_BY_CATEGORY.forEach(
                (cat, want) -> assertThat(actual.get(cat)).as(cat).containsExactly(want));
        assertThat(actual.values().stream().mapToInt(c -> c[0]).sum()).isEqualTo(290);
        assertThat(actual.values().stream().mapToInt(c -> c[1]).sum()).isEqualTo(2);
    }

    @Test
    void popularAndRecentOnlyIncludeUsableTools() throws Exception {
        for (String path : new String[] {"popular", "recent"}) {
            JsonNode list =
                    body(mvc.perform(get("/api/v1/public/tools/" + path + "?limit=50")).andReturn())
                            .path("data");
            for (JsonNode t : list)
                assertThat(t.path("status").asText()).isIn("IMPLEMENTED", "TESTED", "READY");
        }
    }

    @Test
    void sitemapListsOnlyUsableToolPages() throws Exception {
        JsonNode s = body(mvc.perform(get("/api/v1/public/sitemap")).andReturn()).path("data");
        Set<String> paths = new HashSet<>();
        s.forEach(n -> paths.add(n.path("path").asText()));
        assertThat(paths)
                .contains(
                        "/merge-pdf",
                        "/jpg-to-png",
                        "/image-editor",
                        "/compress-image",
                        "/json-formatter",
                        "/jwt-decoder",
                        "/remove-extra-spaces",
                        "/word-frequency-counter",
                        "/create-zip-archive",
                        "/word-to-txt",
                        "/merge-excel-workbooks",
                        "/clean-csv-data",
                        "/csv-to-sql-inserts",
                        "/wifi-qr-generator",
                        "/barcode-generator",
                        "/scientific-calculator",
                        "/loan-emi-calculator",
                        "/timezone-converter",
                        "/working-days-calculator",
                        "/length-distance-converter",
                        "/temperature-converter",
                        "/color-harmony-generator",
                        "/aes-gcm-text-encryptor");
        assertThat(paths).doesNotContain("/summarize-pdf", "/optimize-pdf", "/blur-image");
        assertThat(paths.stream().filter(p -> p.length() > 1).count()).isEqualTo(292);
    }

    @Test
    void adminCanManageStatusAndAuditLogsRecordChanges() throws Exception {
        String merge = toolId("merge-pdf");
        mvc.perform(
                        admin(put("/api/v1/admin/tools/" + merge))
                                .contentType(MediaType.APPLICATION_JSON)
                                .content("{\"status\":\"READY\"}"))
                .andExpect(status().isOk());
        mvc.perform(get("/api/v1/public/tools/merge-pdf")).andExpect(status().isOk());
        MvcResult audit =
                mvc.perform(
                                admin(post("/api/v1/admin/audit-logs/all"))
                                        .contentType(MediaType.APPLICATION_JSON)
                                        .content("{\"entityType\":\"tool\",\"pageSize\":5}"))
                        .andReturn();
        assertThat(body(audit).path("data").path("totalElements").asInt())
                .isGreaterThanOrEqualTo(1);
    }

    @Test
    void disabledCategoryDisappearsFromPublicApi() throws Exception {
        JsonNode cats =
                body(mvc.perform(admin(get("/api/v1/admin/categories"))).andReturn()).path("data");
        String id = null;
        for (JsonNode c : cats)
            if (c.path("slug").asText().equals("pdf-tools")) id = c.path("id").asText();
        mvc.perform(
                        admin(put("/api/v1/admin/categories/" + id))
                                .contentType(MediaType.APPLICATION_JSON)
                                .content("{\"status\":\"DISABLED\"}"))
                .andExpect(status().isOk());
        try {
            Set<String> disabledSlugs = new HashSet<>();
            categories().forEach(c -> disabledSlugs.add(c.path("slug").asText()));
            assertThat(disabledSlugs).doesNotContain("pdf-tools");
        } finally {
            mvc.perform(
                            admin(put("/api/v1/admin/categories/" + id))
                                    .contentType(MediaType.APPLICATION_JSON)
                                    .content("{\"status\":\"ACTIVE\"}"))
                    .andExpect(status().isOk());
        }
        Set<String> restoredSlugs = new HashSet<>();
        categories().forEach(c -> restoredSlugs.add(c.path("slug").asText()));
        assertThat(restoredSlugs).contains("pdf-tools");
    }

    @Test
    void localeParameterReturnsRealKhmerTranslationsWhenRequested() throws Exception {
        JsonNode khCats =
                body(mvc.perform(get("/api/v1/public/categories?lang=kh"))
                                .andExpect(status().isOk())
                                .andReturn())
                        .path("data");
        assertThat(khCats).hasSize(16);
        assertThat(khCats.get(0).path("name").asText()).isEqualTo("ឧបករណ៍ PDF");
        assertThat(khCats.get(1).path("name").asText()).isEqualTo("ឧបករណ៍រូបភាព");
        assertThat(khCats.get(2).path("name").asText()).isEqualTo("ឧបករណ៍អ្នកអភិវឌ្ឍន៍");
        assertThat(khCats.get(3).path("name").asText()).isEqualTo("ឧបករណ៍វីដេអូ");
        assertThat(khCats.get(4).path("name").asText()).isEqualTo("ឧបករណ៍សំឡេង");
        assertThat(khCats.get(5).path("name").asText()).isEqualTo("ឧបករណ៍អក្សរ");
        assertThat(khCats.get(6).path("name").asText()).isEqualTo("ឧបករណ៍ឯកសារ និងការិយាល័យ");
        assertThat(khCats.get(7).path("name").asText()).isEqualTo("ឧបករណ៍ឯកសារ និងបណ្ណសារ");
        assertThat(khCats.get(8).path("name").asText()).isEqualTo("ឧបករណ៍ទិន្នន័យ និង CSV");
        assertThat(khCats.get(9).path("name").asText()).isEqualTo("ឧបករណ៍ QR និងបាកូដ");
        assertThat(khCats.get(10).path("name").asText()).isEqualTo("ឧបករណ៍គណនា");
        assertThat(khCats.get(11).path("name").asText()).isEqualTo("ឧបករណ៍បំលែងឯកតា");
        assertThat(khCats.get(12).path("name").asText()).isEqualTo("ឧបករណ៍កាលបរិច្ឆេទ និងពេលវេលា");
        assertThat(khCats.get(13).path("name").asText()).isEqualTo("ឧបករណ៍ពណ៌");
        assertThat(khCats.get(14).path("name").asText()).isEqualTo("ឧបករណ៍សុវត្ថិភាព និងឯកជនភាព");

        JsonNode khTool =
                body(mvc.perform(
                                        get("/api/v1/public/tools/pdf-to-png")
                                                .header("Accept-Language", "kh"))
                                .andExpect(status().isOk())
                                .andReturn())
                        .path("data");
        assertThat(khTool.path("tool").path("name").asText()).isEqualTo("បំលែង PDF ទៅជា PNG");
    }

    @Test
    void adminEndpointsRequireStaff() throws Exception {
        mvc.perform(
                        post("/api/v1/admin/tools/all")
                                .contentType(MediaType.APPLICATION_JSON)
                                .content("{}"))
                .andExpect(status().isUnauthorized());
        mvc.perform(
                        bearer(
                                post("/api/v1/admin/tools/all")
                                        .contentType(MediaType.APPLICATION_JSON)
                                        .content("{}"),
                                newUser().get("token")))
                .andExpect(status().isForbidden());
    }

    private static final java.util.List<String> MULTI_FILE_PDF_TOOLS =
            java.util.List.of(
                    "compress-pdf",
                    "excel-to-pdf",
                    "pdf-to-excel",
                    "pdf-to-powerpoint",
                    "pdf-to-word",
                    "powerpoint-to-pdf",
                    "word-to-pdf");

    /**
     * Flyway V32 + catalog JSON: the curated single-input PDF tools take up to 50 files (min stays
     * 1) with a plural label.
     */
    @Test
    void curatedPdfToolsAcceptUpToFiftyFiles() throws Exception {
        for (String slug : MULTI_FILE_PDF_TOOLS) {
            JsonNode files =
                    body(mvc.perform(admin(get("/api/v1/admin/tools/preview/" + slug)))
                                    .andExpect(status().isOk())
                                    .andReturn())
                            .path("data")
                            .path("detail")
                            .path("definition")
                            .path("files");
            assertThat(files.path("max").asInt()).as(slug + " files.max").isEqualTo(50);
            assertThat(files.path("min").asInt()).as(slug + " files.min").isEqualTo(1);
            assertThat(files.path("label").asText()).as(slug + " label").endsWith("files");
        }
    }

    @Test
    void intentionallyFixedFileCountToolsAreUnchanged() throws Exception {
        JsonNode merge =
                body(mvc.perform(admin(get("/api/v1/admin/tools/preview/merge-pdf"))).andReturn())
                        .path("data")
                        .path("detail")
                        .path("definition")
                        .path("files");
        assertThat(merge.path("min").asInt()).isEqualTo(2);
        JsonNode rotate =
                body(mvc.perform(admin(get("/api/v1/admin/tools/preview/rotate-pdf"))).andReturn())
                        .path("data")
                        .path("detail")
                        .path("definition")
                        .path("files");
        assertThat(rotate.path("max").asInt()).isEqualTo(1);
    }

    @org.springframework.beans.factory.annotation.Autowired
    org.springframework.jdbc.core.JdbcTemplate jdbc;

    @org.springframework.beans.factory.annotation.Autowired
    com.shadowtools.config.AppProperties appProperties;

    /**
     * Runs the real V32 migration statements against rows that still hold the old single-file
     * definition.
     */
    @Test
    void flywayV32RewritesOldSingleFileDefinitionsAndLeavesOtherToolsAlone() throws Exception {
        String old =
                "{\"files\":{\"label\":\"PDF"
                    + " file\",\"accept\":[\".pdf\"],\"min\":1,\"max\":1},\"options\":[],\"output\":\"pdf\"}";
        String rotateBefore =
                jdbc.queryForObject(
                        "select definition_json from tool_definitions where slug = 'rotate-pdf'",
                        String.class);
        jdbc.update(
                "update tool_definitions set definition_json = ? where slug = 'compress-pdf'", old);

        String sql =
                new String(
                        new org.springframework.core.io.ClassPathResource(
                                        "db/migration/V32__pdf_multifile_batch.sql")
                                .getInputStream()
                                .readAllBytes(),
                        java.nio.charset.StandardCharsets.UTF_8);
        int ran = 0;
        for (String block : sql.split(";\\s*\\n")) {
            String stmt =
                    java.util.Arrays.stream(block.split("\\n"))
                            .filter(l -> !l.trim().startsWith("--"))
                            .collect(java.util.stream.Collectors.joining("\n"))
                            .trim();
            if (stmt.toUpperCase().startsWith("UPDATE")) {
                jdbc.execute(stmt);
                ran++;
            }
        }
        assertThat(ran).isGreaterThanOrEqualTo(6);

        String compressed =
                jdbc.queryForObject(
                        "select definition_json from tool_definitions where slug = 'compress-pdf'",
                        String.class);
        assertThat(compressed)
                .contains("\"label\":\"PDF files\"")
                .contains("\"max\":50")
                .doesNotContain("\"max\":1}");
        assertThat(
                        jdbc.queryForObject(
                                "select definition_json from tool_definitions where slug ="
                                        + " 'rotate-pdf'",
                                String.class))
                .isEqualTo(rotateBefore); // not a multi-file tool
    }

    @Test
    void publicLimitsEndpointMatchesConfiguredBackendLimits() throws Exception {
        JsonNode limits =
                body(mvc.perform(get("/api/v1/public/limits"))
                                .andExpect(status().isOk())
                                .andReturn())
                        .path("data");
        assertThat(limits.path("maxFileMb").asInt())
                .isEqualTo(appProperties.getLimits().getMaxFileMb());
        assertThat(limits.path("maxBatchMb").asInt())
                .isEqualTo(appProperties.getLimits().getMaxBatchMb());
        assertThat(limits.path("maxBatchOutputMb").asInt())
                .isEqualTo(appProperties.getLimits().getMaxBatchOutputMb());
        assertThat(limits.path("maxPages").asInt())
                .isEqualTo(appProperties.getLimits().getMaxPages());
        assertThat(limits.path("batchEnabled").asBoolean())
                .isEqualTo(appProperties.getLimits().getBatchEnabled());
    }
}
