package com.shadowtools.feature;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.fasterxml.jackson.databind.JsonNode;
import com.shadowtools.support.AbstractApiTest;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.core.io.ClassPathResource;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.web.servlet.MvcResult;

import java.nio.charset.StandardCharsets;
import java.util.Arrays;
import java.util.HashMap;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.stream.Collectors;

class CategoryApiTest extends AbstractApiTest {

    @Autowired private com.shadowtools.features.catalog.masterdata.component.ClientManifestService manifest;

    @Autowired private org.flywaydb.core.Flyway flyway;

    private Map<String, com.shadowtools.support.SeededToolFamilies.Family> families() {
        return com.shadowtools.support.SeededToolFamilies.load(flyway, json);
    }

    private int familyReady(com.shadowtools.support.SeededToolFamilies.Family family) {
        return (int) family.created().stream().filter(manifest::isAvailable).count();
    }

    private int newReadyTools() {
        return families().values().stream().mapToInt(this::familyReady).sum();
    }

    private int newDeveloperTools() {
        return families().values().stream()
                .filter(family -> family.parent().equals("developer-tools"))
                .mapToInt(this::familyReady)
                .sum();
    }

    private int publicSubcategories() {
        return STRATEGY_BY_CATEGORY.size() + (int) families().entrySet().stream()
                .filter(entry -> !STRATEGY_BY_CATEGORY.containsKey(entry.getKey()))
                .filter(entry -> familyReady(entry.getValue()) > 0
                        || entry.getValue().linked().stream().anyMatch(manifest::isAvailable))
                .count();
    }

    private JsonNode categories() throws Exception {
        return body(mvc.perform(
                                        post("/api/v1/public/categories/list")
                                                .contentType(MediaType.APPLICATION_JSON)
                                                .content("{}"))
                                .andExpect(status().isOk())
                                .andReturn())
                .path("data");
    }

    /** The subcategories (level 1): what used to be the 16 old categories. */
    private JsonNode subcategories() throws Exception {
        return body(mvc.perform(
                                        post("/api/v1/public/categories/list")
                                                .contentType(MediaType.APPLICATION_JSON)
                                                .content("{\"level\":1}"))
                                .andExpect(status().isOk())
                                .andReturn())
                .path("data");
    }

    @Test
    void registryHoldsCuratedCategoriesAndToolsAllUsableOnPublic() throws Exception {
        JsonNode adminCats =
                body(mvc.perform(admin(post("/api/v1/admin/categories/tree"))).andReturn())
                        .path("data");
        assertThat(adminCats).hasSize(6);
        assertThat(jdbc.queryForObject("select count(*) from tool_definitions where is_deleted = false", Integer.class))
                .isEqualTo(293 + com.shadowtools.support.SeededToolFamilies.JSON_EXPANSION_TOOLS + families().values().stream().mapToInt(family -> family.created().size()).sum());
        JsonNode cats = subcategories();
        assertThat(cats).hasSize(publicSubcategories());
        int totalImpl = 0;
        for (JsonNode c : cats) totalImpl += c.path("implementedTools").asInt();
        // The legacy fixture has 18 cross-subcategory placements (21 minus the Other Dev Tools links and one duplicate).
        assertThat(totalImpl).isEqualTo(293 + com.shadowtools.support.SeededToolFamilies.JSON_EXPANSION_TOOLS + 18 + newReadyTools() + families().values().stream()
                .mapToInt(family -> (int) java.util.stream.Stream.concat(family.linked().stream(), family.moved().stream())
                        .filter(manifest::isAvailable).count()).sum());
        MvcResult all =
                mvc.perform(
                                post("/api/v1/public/tools/all")
                                        .contentType(MediaType.APPLICATION_JSON)
                                        .content("{\"pageSize\":100}"))
                        .andReturn();
        assertThat(body(all).path("data").path("totalElements").asInt()).isEqualTo(293 + com.shadowtools.support.SeededToolFamilies.JSON_EXPANSION_TOOLS + newReadyTools());
    }

    @Test
    void toolSearchBySlugsReturnsOnlyThosePublicToolsAndLimitsTheBatch() throws Exception {
        String hidden = "crop-image";
        jdbc.update("update tool_definitions set published = false where slug = ?", hidden);
        try {
            JsonNode page =
                    body(mvc.perform(
                                            post("/api/v1/public/tools/all")
                                                    .contentType(MediaType.APPLICATION_JSON)
                                                    .content(
                                                            "{\"slugs\":[\"resize-image\",\"jpg-to-png\",\""
                                                                    + hidden
                                                                    + "\",\"no-such-tool\"],\"pageSize\":50}"))
                                    .andExpect(status().isOk())
                                    .andReturn())
                            .path("data");
            Set<String> slugs = new HashSet<>();
            page.path("content").forEach(n -> slugs.add(n.path("slug").asText()));
            assertThat(slugs).containsExactlyInAnyOrder("resize-image", "jpg-to-png");
        } finally {
            jdbc.update("update tool_definitions set published = true where slug = ?", hidden);
        }

        String tooMany = String.join(",", java.util.Collections.nCopies(51, "\"resize-image\""));
        for (String slugs : new String[] {tooMany, "\"Not A Slug\"", "null"}) {
            mvc.perform(
                            post("/api/v1/public/tools/all")
                                    .contentType(MediaType.APPLICATION_JSON)
                                    .content("{\"slugs\":[" + slugs + "]}"))
                    .andExpect(status().isBadRequest());
        }
    }

    @Test
    void imageToolsCategoryIsActiveWithCuratedToolsAndKhmerCopy() throws Exception {
        JsonNode cats = categories();
        JsonNode image = null;
        for (JsonNode c : cats) if (c.path("slug").asText().equals("image-tools")) image = c;
        assertThat(image).isNotNull();
        assertThat(image.path("name").asText()).isEqualTo("Image");
        assertThat(image.path("implementedTools").asInt()).isEqualTo(16);

        JsonNode list =
                body(mvc.perform(
                                        post("/api/v1/public/tools/all")
                                                .contentType(MediaType.APPLICATION_JSON)
                                                .content(
                                                        "{\"subcategorySlug\":\"image-tools\",\"pageSize\":100}"))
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
    void usabilityFollowsStatusAndEngineAvailability() throws Exception {
        JsonNode tools =
                body(mvc.perform(
                                        post("/api/v1/public/tools/all")
                                                .contentType(MediaType.APPLICATION_JSON)
                                                .content(
                                                        "{\"subcategorySlug\":\"pdf-tools\",\"search\":\"merge\",\"pageSize\":50}"))
                                .andReturn())
                        .path("data")
                        .path("content");
        Map<String, Boolean> usable = new HashMap<>();
        for (JsonNode t : tools) usable.put(t.path("slug").asText(), t.path("usable").asBoolean());
        assertThat(usable.get("merge-pdf")).isTrue(); // implemented + engine listed in the client manifest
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
                                                        "{\"subcategorySlug\":\"pdf-tools\",\"pageSize\":10,\"pageNo\":2}"))
                                .andReturn())
                        .path("data");
        assertThat(page.path("content")).hasSize(10);
        assertThat(page.path("totalElements").asInt()).isEqualTo(23); // 22 + linked json-to-pdf
        JsonNode usableOnly =
                body(mvc.perform(
                                        post("/api/v1/public/tools/all")
                                                .contentType(MediaType.APPLICATION_JSON)
                                                .content("{\"usableOnly\":true,\"pageSize\":100}"))
                                .andReturn())
                        .path("data");
        assertThat(usableOnly.path("totalElements").asInt()).isEqualTo(293 + com.shadowtools.support.SeededToolFamilies.JSON_EXPANSION_TOOLS + newReadyTools());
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
        // Linked tools whose primary category is elsewhere still count here: five Color tools, and Lorem Ipsum (Documents) in Data Generators.
        int expectedDeveloperTools = 172
                + com.shadowtools.support.SeededToolFamilies.JSON_EXPANSION_TOOLS
                + newDeveloperTools()
                + (families().containsKey("color-tools") ? 5 : 0)
                + (families().containsKey("data-generators") ? 1 : 0);
        assertThat(dev.path("implementedTools").asInt()).isEqualTo(expectedDeveloperTools);

        JsonNode list =
                body(mvc.perform(
                                        post("/api/v1/public/tools/all")
                                                .contentType(MediaType.APPLICATION_JSON)
                                                .content(
                                                        "{\"categorySlug\":\"developer-tools\",\"pageSize\":100}"))
                                .andReturn())
                        .path("data");
        assertThat(list.path("totalElements").asInt()).isEqualTo(expectedDeveloperTools);
        Set<String> slugs = new HashSet<>();
        list.path("content").forEach(n -> slugs.add(n.path("slug").asText()));
        for (int page = 2; page <= list.path("totalPages").asInt(); page++) {
            JsonNode next =
                    body(mvc.perform(
                                            post("/api/v1/public/tools/all")
                                                    .contentType(MediaType.APPLICATION_JSON)
                                                    .content("{\"categorySlug\":\"developer-tools\",\"pageSize\":100,\"pageNo\":" + page + "}"))
                                    .andExpect(status().isOk())
                                    .andReturn())
                            .path("data");
            next.path("content").forEach(n -> slugs.add(n.path("slug").asText()));
        }
        assertThat(slugs)
                .contains(
                        "free-api",
                        "free-movie-api",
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
        assertThat(text.path("name").asText()).isEqualTo("Text");
        assertThat(text.path("implementedTools").asInt()).isEqualTo(13);

        JsonNode list =
                body(mvc.perform(
                                        post("/api/v1/public/tools/all")
                                                .contentType(MediaType.APPLICATION_JSON)
                                                .content(
                                                        "{\"subcategorySlug\":\"text-tools\",\"pageSize\":100}"))
                                .andReturn())
                        .path("data");
        assertThat(list.path("totalElements").asInt()).isEqualTo(13);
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
                                                        "{\"subcategorySlug\":\"pdf-tools\",\"pageSize\":50,\"pageNo\":1}"))
                                .andReturn())
                        .path("data");
        // json-to-pdf is linked into the PDF subcategory (tool_category_links) and listed there too
        assertThat(list.path("totalElements").asInt()).isEqualTo(23);
        list.path("content")
                .forEach(
                        n -> {
                            if ("pdf-tools".equals(n.path("subcategorySlug").asText()))
                                slugs.add(n.path("slug").asText());
                        });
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
        // Calculator Tools run client-side and stay usable (they are listed in the client manifest)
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
                    "powerpoint-to-images",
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
    }

    /**
     * subcategory slug -> {CLIENT_SIDE, SERVER_API} after the V56 category hierarchy.
     */
    private static final Map<String, int[]> STRATEGY_BY_CATEGORY =
            Map.ofEntries(
                    Map.entry("pdf-tools", new int[] {22, 0}),
                    Map.entry("image-tools", new int[] {16, 0}),
                    Map.entry("json-tools", new int[] {150, 0}),
                    Map.entry("data-formats", new int[] {31, 0}),
                    Map.entry("encoding", new int[] {9, 0}),
                    Map.entry("sql-tools", new int[] {7, 0}),
                    Map.entry("security-tools", new int[] {6, 0}),
                    Map.entry("api-tools", new int[] {7, 0}),
                    Map.entry("free-apis", new int[] {0, 2}),
                    Map.entry("video-tools", new int[] {10, 0}),
                    Map.entry("audio-tools", new int[] {8, 0}),
                    Map.entry("text-tools", new int[] {13, 0}),
                    Map.entry("office-tools", new int[] {8, 0}),
                    Map.entry("archive-tools", new int[] {3, 0}),
                    Map.entry("csv-excel-tools", new int[] {7, 0}),
                    Map.entry("qr-barcode-tools", new int[] {6, 0}),
                    Map.entry("calculators", new int[] {10, 0}),
                    Map.entry("unit-converters", new int[] {8, 0}),
                    Map.entry("date-time-tools", new int[] {7, 0}),
                    Map.entry("color-tools", new int[] {5, 0}),
                    Map.entry("security-privacy", new int[] {5, 0}));

    @Test
    void everyCategoryHasTheExpectedClientAndServerSplit() throws Exception {
        Map<String, int[]> actual = new HashMap<>();
        int seen = 0;
        for (int page = 1; page <= 200; page++) {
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
                int[] c = actual.computeIfAbsent(n.path("subcategorySlug").asText(), k -> new int[2]);
                String strategy = n.path("strategy").asText();
                if ("CLIENT_SIDE".equals(strategy)) c[0]++;
                else if ("SERVER_API".equals(strategy)) {
                    assertThat(n.path("slug").asText()).isIn("free-api", "free-movie-api");
                    c[1]++;
                } else
                    throw new AssertionError(
                            n.path("slug").asText() + " has unexpected strategy " + strategy);
                seen++;
            }
        }
        assertThat(seen).isEqualTo(293 + com.shadowtools.support.SeededToolFamilies.JSON_EXPANSION_TOOLS + newReadyTools());
        Map<String, int[]> wanted = new HashMap<>(STRATEGY_BY_CATEGORY);
        families().forEach((slug, family) -> {
            int moved = (int) family.moved().stream().filter(manifest::isAvailable).count();
            int ready = familyReady(family) + moved;
            if (moved > 0) wanted.computeIfPresent("data-formats", (key, counts) -> new int[] {counts[0] - moved, counts[1]});
            if (ready > 0) wanted.merge(slug, new int[] {ready, 0}, (base, added) -> new int[] {base[0] + added[0], base[1]});
        });
        if (families().containsKey("uuid-id-generators")) {
            // V67 moves legacy uuid-generator into uuid-id-generators when present, instead of falling back to encoding.
            wanted.computeIfPresent("encoding", (key, counts) -> new int[] {counts[0] - 1, counts[1]});
            wanted.merge("uuid-id-generators", new int[] {1, 0}, (base, added) -> new int[] {base[0] + added[0], base[1]});
        }
        assertThat(actual.keySet()).containsExactlyInAnyOrderElementsOf(wanted.keySet());
        wanted.forEach(
                (cat, want) -> assertThat(actual.get(cat)).as(cat).containsExactly(want));
        assertThat(actual.values().stream().mapToInt(c -> c[0]).sum()).isEqualTo(291 + com.shadowtools.support.SeededToolFamilies.JSON_EXPANSION_TOOLS + newReadyTools());
        assertThat(actual.values().stream().mapToInt(c -> c[1]).sum()).isEqualTo(2);
    }

    @Test
    void popularAndRecentOnlyIncludeUsableTools() throws Exception {
        for (String path : new String[] {"popular"}) {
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
        assertThat(paths.stream().filter(p -> !p.startsWith("/categories/")).count())
                .isEqualTo(293 + com.shadowtools.support.SeededToolFamilies.JSON_EXPANSION_TOOLS + newReadyTools());
        assertThat(paths)
                .contains(
                        "/categories/developer-tools",
                        "/categories/developer-tools/json-tools",
                        "/categories/documents/pdf-tools");
        assertThat(paths).contains("/categories/developer-tools/nginx-tools");
    }

    @Test
    void adminCanManageStatus() throws Exception {
        String merge = toolId("merge-pdf");
        mvc.perform(
                        admin(put("/api/v1/admin/tools/" + merge))
                                .contentType(MediaType.APPLICATION_JSON)
                                .content("{\"status\":\"READY\"}"))
                .andExpect(status().isOk());
        mvc.perform(get("/api/v1/public/tools/merge-pdf")).andExpect(status().isOk());
    }

    @Test
    void disabledCategoryDisappearsFromPublicApi() throws Exception {
        String id = jdbc.queryForObject("select id from tool_categories where slug = 'pdf-tools'", java.util.UUID.class)
                .toString();
        mvc.perform(
                        admin(post("/api/v1/admin/categories/update"))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"id\":\"" + id + "\",\"status\":\"DISABLED\"}"))
                .andExpect(status().isOk());
        try {
            Set<String> disabledSlugs = new HashSet<>();
            subcategories().forEach(c -> disabledSlugs.add(c.path("slug").asText()));
            assertThat(disabledSlugs).doesNotContain("pdf-tools");
        } finally {
            mvc.perform(
                            admin(post("/api/v1/admin/categories/update"))
                                    .contentType(MediaType.APPLICATION_JSON)
                                    .content("{\"id\":\"" + id + "\",\"status\":\"ACTIVE\"}"))
                    .andExpect(status().isOk());
        }
        Set<String> restoredSlugs = new HashSet<>();
        subcategories().forEach(c -> restoredSlugs.add(c.path("slug").asText()));
        assertThat(restoredSlugs).contains("pdf-tools");
    }

    @Test
    void localeParameterReturnsRealKhmerTranslationsWhenRequested() throws Exception {
        JsonNode khCats =
                body(mvc.perform(
                                        post("/api/v1/public/categories/list?lang=kh")
                                                .contentType(MediaType.APPLICATION_JSON)
                                                .content("{\"level\":1}"))
                                .andExpect(status().isOk())
                                .andReturn())
                        .path("data");
        assertThat(khCats).hasSize(publicSubcategories());
        Map<String, String> kh = new HashMap<>();
        khCats.forEach(c -> kh.put(c.path("slug").asText(), c.path("name").asText()));
        assertThat(kh)
                .containsEntry("pdf-tools", "PDF")
                .containsEntry("image-tools", "រូបភាព")
                .containsEntry("json-tools", "JSON")
                .containsEntry("xml-tools", "ឧបករណ៍ XML")
                .containsEntry("video-tools", "វីដេអូ")
                .containsEntry("audio-tools", "សំឡេង")
                .containsEntry("text-tools", "អត្ថបទ")
                .containsEntry("office-tools", "ការិយាល័យ")
                .containsEntry("archive-tools", "បណ្ណសារ")
                .containsEntry("csv-excel-tools", "CSV និង Excel")
                .containsEntry("qr-barcode-tools", "QR និងបាកូដ")
                .containsEntry("calculators", "ម៉ាស៊ីនគណនា")
                .containsEntry("unit-converters", "ឧបករណ៍បំលែងឯកតា")
                .containsEntry("date-time-tools", "កាលបរិច្ឆេទ និងពេលវេលា")
                .containsEntry("color-tools", "ឧបករណ៍ពណ៌")
                .containsEntry("security-privacy", "សុវត្ថិភាព និងឯកជនភាព")
                .containsEntry("nginx-tools", "ឧបករណ៍ Nginx");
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
        mvc.perform(get("/api/v1/admin/tools/preview/merge-pdf")).andExpect(status().isUnauthorized());
        mvc.perform(bearer(get("/api/v1/admin/tools/preview/merge-pdf"), newUser().get("token")))
                .andExpect(status().isForbidden());
    }

    private static final List<String> MULTI_FILE_PDF_TOOLS =
            List.of(
                    "compress-pdf",
                    "excel-to-pdf",
                    "pdf-to-excel",
                    "pdf-to-powerpoint",
                    "pdf-to-word",
                    "powerpoint-to-pdf",
                    "word-to-pdf");

    /**
     * Flyway V32 + category JSON: the curated single-input PDF tools take up to 50 files (min stays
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

    @Autowired
    JdbcTemplate jdbc;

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
                        new ClassPathResource(
                                        "db/migration/V32__pdf_multifile_batch.sql")
                                .getInputStream()
                                .readAllBytes(),
                        StandardCharsets.UTF_8);
        int ran = 0;
        for (String block : sql.split(";\\s*\\n")) {
            String stmt =
                    Arrays.stream(block.split("\\n"))
                            .filter(l -> !l.trim().startsWith("--"))
                            .collect(Collectors.joining("\n"))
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
}
