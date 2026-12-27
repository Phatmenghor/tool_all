package com.shadowtools.feature;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.fasterxml.jackson.databind.JsonNode;
import com.shadowtools.support.AbstractApiTest;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.MvcResult;
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder;

/** The category -> subcategory -> group hierarchy: migration result, public reads, admin edits. */
class CategoryHierarchyApiTest extends AbstractApiTest {

    // ───────────── helpers ─────────────

    private JsonNode pub(String path, String body) throws Exception {
        return body(
                        mvc.perform(
                                        post("/api/v1/public/" + path)
                                                .contentType(MediaType.APPLICATION_JSON)
                                                .content(body))
                                .andExpect(status().isOk())
                                .andReturn())
                .path("data");
    }

    private MvcResult adm(String path, String body) throws Exception {
        MockHttpServletRequestBuilder r =
                admin(post("/api/v1/admin/" + path))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(body);
        return mvc.perform(r).andReturn();
    }

    private JsonNode admOk(String path, String body) throws Exception {
        MvcResult r = adm(path, body);
        assertThat(r.getResponse().getStatus()).as(path + " " + body).isLessThan(300);
        return body(r).path("data");
    }

    private int admStatus(String path, String body) throws Exception {
        return adm(path, body).getResponse().getStatus();
    }

    private String createNode(String parentId, String name) throws Exception {
        String slug = "t-" + UUID.randomUUID().toString().substring(0, 12);
        String p = parentId == null ? "" : "\"parentId\":\"" + parentId + "\",";
        return admOk(
                        "categories/create",
                        "{" + p + "\"name\":\"" + name + "\",\"slug\":\"" + slug + "\"}")
                .path("id")
                .asText();
    }

    private JsonNode find(JsonNode tree, String slug) {
        for (JsonNode n : tree) {
            if (n.path("slug").asText().equals(slug)) return n;
            JsonNode in = find(n.path("children"), slug);
            if (in != null) return in;
        }
        return null;
    }

    private String idOf(String slug) throws Exception {
        return find(admOk("categories/tree", "{}"), slug).path("id").asText();
    }

    private String toolIdOf(String slug) throws Exception {
        return toolId(slug);
    }

    // ───────────── migration result ─────────────

    @Test
    void everyToolHasExactlyOneSubcategoryAndEveryCategoryHasSubcategories() {
        assertThat(
                        jdbc.queryForObject(
                                "select count(*) from tool_definitions where subcategory_id is null",
                                Integer.class))
                .isZero();
        assertThat(
                        jdbc.queryForObject(
                                "select count(*) from tool_definitions t join tool_categories s on s.id ="
                                        + " t.subcategory_id where s.level <> 1 or s.parent_id <> t.category_id",
                                Integer.class))
                .isZero();
        assertThat(
                        jdbc.queryForObject(
                                "select count(*) from tool_definitions t join tool_categories g on g.id ="
                                        + " t.group_id where g.level <> 2 or g.parent_id <> t.subcategory_id",
                                Integer.class))
                .isZero();
        assertThat(
                        jdbc.queryForObject(
                                "select count(*) from tool_categories c where c.level = 0 and not c.is_deleted and not exists"
                                        + " (select 1 from tool_categories s where s.parent_id = c.id and not s.is_deleted)",
                                Integer.class))
                .isZero();
        assertThat(
                        jdbc.queryForObject(
                                "select count(*) from tool_categories where level = 0 and not is_deleted", Integer.class))
                .isEqualTo(6);
    }

    @Test
    void oldCategorySlugsAreRecordedForRedirects() throws Exception {
        JsonNode r = pub("categories/redirects", "{}");
        assertThat(r).hasSize(18);
        Map<String, String> m = new java.util.HashMap<>();
        r.forEach(n -> m.put(n.path("oldSlug").asText(), n.path("path").asText()));
        assertThat(m)
                .containsEntry("pdf-tools", "documents/pdf-tools")
                .containsEntry("document-office-tools", "documents/office-tools")
                .containsEntry("json-tools", "developer-tools/json-tools")
                .containsEntry("developer-tools", "developer-tools")
                .containsEntry("color-tools", "developer-tools/color-tools")
                .containsEntry("images-design/color-tools", "developer-tools/color-tools")
                .containsEntry("unit-conversion-tools", "calculators-converters/unit-converters")
                .containsEntry("security-privacy-tools", "files-data/security-privacy");
    }

    // ───────────── public reads ─────────────

    @Test
    void publicTreeHasCountsThatAddUp() throws Exception {
        JsonNode tree = pub("categories/tree", "{}");
        assertThat(tree).hasSize(6);
        JsonNode dev = find(tree, "developer-tools");
        assertThat(dev.path("level").asInt()).isZero();
        assertThat(dev.path("path").asText()).isEqualTo("developer-tools");
        JsonNode json = find(dev.path("children"), "json-tools");
        assertThat(json.path("path").asText()).isEqualTo("developer-tools/json-tools");
        assertThat(json.path("childCount").asInt()).isEqualTo(5);
        int inGroups = 0;
        for (JsonNode g : json.path("children")) {
            assertThat(g.path("level").asInt()).isEqualTo(2);
            assertThat(g.path("path").asText()).startsWith("developer-tools/json-tools/");
            inGroups += g.path("implementedTools").asInt();
        }
        assertThat(inGroups).isEqualTo(103); // the JSON tools themselves; 4 more are linked in
        assertThat(json.path("implementedTools").asInt()).isEqualTo(107);
        // a category holds the usable tools of its subcategories (links to other categories add)
        int sum = 0;
        for (JsonNode sub : dev.path("children")) sum += sub.path("implementedTools").asInt();
        assertThat(dev.path("implementedTools").asInt()).isLessThanOrEqualTo(sum);
        // Khmer names come with ?lang=kh
        JsonNode kh = pub("categories/tree?lang=kh", "{}");
        assertThat(find(kh, "developer-tools").path("name").asText()).isEqualTo("ឧបករណ៍អ្នកអភិវឌ្ឍន៍");
        assertThat(find(kh, "documents").path("name").asText()).isEqualTo("ឯកសារ");
    }

    @Test
    void nodeReturnsBreadcrumbsChildrenToolsFeaturedPopularAndRelated() throws Exception {
        JsonNode n =
                pub(
                        "categories/node",
                        "{\"path\":[\"documents\",\"pdf-tools\"],\"pageSize\":10}");
        assertThat(n.path("node").path("slug").asText()).isEqualTo("pdf-tools");
        assertThat(n.path("breadcrumbs")).hasSize(2);
        assertThat(n.path("breadcrumbs").get(0).path("slug").asText()).isEqualTo("documents");
        assertThat(n.path("breadcrumbs").get(1).path("path").asText()).isEqualTo("documents/pdf-tools");
        assertThat(n.path("children")).isEmpty();
        assertThat(n.path("tools").path("totalElements").asInt()).isEqualTo(23); // 22 + linked json-to-pdf
        assertThat(n.path("tools").path("content")).hasSize(10);
        assertThat(n.path("featuredTools")).isNotEmpty();
        assertThat(n.path("popularTools")).isNotEmpty();
        assertThat(n.path("relatedNodes")).isNotEmpty(); // siblings: office-tools, text-tools
        Set<String> related = new HashSet<>();
        n.path("relatedNodes").forEach(x -> related.add(x.path("slug").asText()));
        assertThat(related).contains("office-tools").doesNotContain("pdf-tools");

        // a linked tool says so
        JsonNode all =
                pub(
                        "categories/node",
                        "{\"path\":[\"documents\",\"pdf-tools\"],\"pageSize\":100,\"search\":\"json-to-pdf\"}");
        assertThat(all.path("tools").path("content")).hasSize(1);
        assertThat(all.path("tools").path("content").get(0).path("linked").asBoolean()).isTrue();
        assertThat(all.path("tools").path("content").get(0).path("subcategorySlug").asText())
                .isEqualTo("data-formats");

        // a category page lists the tools of every subcategory
        JsonNode cat = pub("categories/node", "{\"path\":[\"documents\"],\"pageSize\":1}");
        assertThat(cat.path("children")).hasSizeGreaterThanOrEqualTo(3);
        assertThat(cat.path("tools").path("totalElements").asInt()).isGreaterThanOrEqualTo(42);

        // a group page
        JsonNode grp =
                pub(
                        "categories/node",
                        "{\"path\":[\"developer-tools\",\"json-tools\",\"json-schema\"],\"pageSize\":50}");
        assertThat(grp.path("breadcrumbs")).hasSize(3);
        assertThat(grp.path("tools").path("totalElements").asInt()).isEqualTo(12);
    }

    @Test
    void nodeRejectsBrokenOrUnknownPaths() throws Exception {
        for (String path :
                List.of(
                        "[\"pdf-tools\"]", // a subcategory is not a top-level path
                        "[\"developer-tools\",\"pdf-tools\"]", // wrong parent
                        "[\"nope\"]",
                        "[\"documents\",\"pdf-tools\",\"json-schema\"]")) {
            mvc.perform(
                            post("/api/v1/public/categories/node")
                                    .contentType(MediaType.APPLICATION_JSON)
                                    .content("{\"path\":" + path + "}"))
                    .andExpect(status().isNotFound());
        }
        for (String bad : List.of("{}", "{\"path\":[]}", "{\"path\":[\"A B\"]}", "{\"path\":[\"a\",\"b\",\"c\",\"d\"]}")) {
            mvc.perform(
                            post("/api/v1/public/categories/node")
                                    .contentType(MediaType.APPLICATION_JSON)
                                    .content(bad))
                    .andExpect(status().isBadRequest());
        }
    }

    @Test
    void categoryListFiltersByLevelParentAndSearch() throws Exception {
        assertThat(pub("categories/list", "{\"level\":0}")).hasSize(6);
        JsonNode docs = pub("categories/list", "{\"parentSlug\":\"documents\"}");
        assertThat(docs).hasSize(3);
        JsonNode found = pub("categories/list", "{\"search\":\"qr\"}");
        assertThat(found).hasSize(1);
        assertThat(found.get(0).path("slug").asText()).isEqualTo("qr-barcode-tools");
        assertThat(pub("categories/list", "{\"featured\":true,\"level\":0}")).hasSize(6);
    }

    @Test
    void toolSearchFiltersByCategorySubcategoryGroupFeaturedAndPopular() throws Exception {
        JsonNode sub =
                pub("tools/all", "{\"subcategorySlug\":\"sql-tools\",\"pageSize\":50}");
        // 253 manifest tools plus 4 earlier JSON/SQL converters that stay in SQL Tools to keep their URLs.
        assertThat(sub.path("totalElements").asInt()).isEqualTo(257);
        sub.path("content")
                .forEach(
                        t ->
                                assertThat(t.path("path").asText())
                                        .startsWith("developer-tools/sql-tools"));
        JsonNode group = pub("tools/all", "{\"groupSlug\":\"json-schema\",\"pageSize\":50}");
        assertThat(group.path("totalElements").asInt()).isEqualTo(12);
        group.path("content").forEach(t -> assertThat(t.path("groupSlug").asText()).isEqualTo("json-schema"));
        // wrong level or unknown slug matches nothing
        assertThat(pub("tools/all", "{\"categorySlug\":\"pdf-tools\"}").path("totalElements").asInt()).isZero();
        assertThat(pub("tools/all", "{\"groupSlug\":\"nope\"}").path("totalElements").asInt()).isZero();
        JsonNode featured = pub("tools/all", "{\"featured\":true,\"pageSize\":100}");
        assertThat(featured.path("totalElements").asInt()).isGreaterThan(10);
        featured.path("content").forEach(t -> assertThat(t.path("featured").asBoolean()).isTrue());
        JsonNode popular = pub("tools/all", "{\"popular\":true,\"pageSize\":100}");
        assertThat(popular.path("totalElements").asInt()).isEqualTo(12);
    }

    @Test
    void toolDetailCarriesBreadcrumbsAndLinks() throws Exception {
        JsonNode d =
                body(mvc.perform(org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get("/api/v1/public/tools/hash-generator")).andReturn())
                        .path("data");
        assertThat(d.path("tool").path("path").asText()).isEqualTo("developer-tools/security-tools/crypto-hash-generators");
        assertThat(d.path("breadcrumbs")).hasSize(3);
        assertThat(d.path("breadcrumbs").get(1).path("slug").asText()).isEqualTo("security-tools");
        Set<String> linked = new HashSet<>();
        d.path("links").forEach(l -> linked.add(l.path("slug").asText()));
        assertThat(linked).containsExactlyInAnyOrder("security-privacy", "security"); // also Nginx > Security
    }

    // ───────────── admin ─────────────

    @Test
    void adminCrudReorderAndTranslations() throws Exception {
        String top = createNode(null, "Fixture Top");
        String subA = createNode(top, "Fixture A");
        String subB = createNode(top, "Fixture B");
        String grp = createNode(subA, "Fixture Group");
        // a group cannot have children
        assertThat(
                        admStatus(
                                "categories/create",
                                "{\"parentId\":\"" + grp + "\",\"name\":\"Too deep\",\"slug\":\"too-deep-"
                                        + UUID.randomUUID().toString().substring(0, 6)
                                        + "\"}"))
                .isEqualTo(422);
        JsonNode got = admOk("categories/get", "{\"id\":\"" + subA + "\"}");
        assertThat(got.path("category").path("level").asInt()).isEqualTo(1);
        assertThat(got.path("category").path("parentId").asText()).isEqualTo(top);
        assertThat(got.path("category").path("childCount").asInt()).isEqualTo(1);
        // duplicate slug
        String slugA = got.path("category").path("slug").asText();
        assertThat(
                        admStatus(
                                "categories/create",
                                "{\"name\":\"Dup\",\"slug\":\"" + slugA + "\"}"))
                .isEqualTo(409);
        // update with translations
        JsonNode upd =
                admOk(
                        "categories/update",
                        "{\"id\":\"" + subA + "\",\"name\":\"Fixture A2\",\"featured\":true,"
                                + "\"translations\":{\"kh\":{\"name\":\"ឧបករណ៍ A\",\"description\":\"ពណ៌នា\"}}}");
        assertThat(upd.path("name").asText()).isEqualTo("Fixture A2");
        assertThat(upd.path("featured").asBoolean()).isTrue();
        JsonNode got2 = admOk("categories/get", "{\"id\":\"" + subA + "\"}");
        assertThat(got2.path("translations").path("kh").path("name").asText()).isEqualTo("ឧបករណ៍ A");
        assertThat(
                        admStatus(
                                "categories/update",
                                "{\"id\":\"" + subA + "\",\"translations\":{\"fr\":{\"name\":\"x\"}}}"))
                .isEqualTo(400);
        // reorder: B before A
        JsonNode re =
                admOk("categories/reorder", "{\"parentId\":\"" + top + "\",\"ids\":[\"" + subB + "\",\"" + subA + "\"]}");
        assertThat(re.get(0).path("id").asText()).isEqualTo(subB);
        assertThat(re.get(0).path("sortOrder").asInt()).isEqualTo(1);
        assertThat(
                        admStatus(
                                "categories/reorder",
                                "{\"parentId\":\"" + top + "\",\"ids\":[\"" + subB + "\"]}"))
                .isEqualTo(422);
        // filters of the admin list
        JsonNode list = admOk("categories/all", "{\"level\":2,\"search\":\"Fixture Group\",\"pageSize\":10}");
        assertThat(list.path("content")).hasSize(1);
        // cleanup, children first; non-empty nodes are refused
        assertThat(admStatus("categories/delete", "{\"id\":\"" + top + "\"}")).isEqualTo(409);
        admOk("categories/delete", "{\"id\":\"" + grp + "\"}");
        admOk("categories/delete", "{\"id\":\"" + subA + "\"}");
        admOk("categories/delete", "{\"id\":\"" + subB + "\"}");
        admOk("categories/delete", "{\"id\":\"" + top + "\"}");
    }

    @Test
    void moveNodeRecomputesToolPlacementAndRespectsDepth() throws Exception {
        String top1 = createNode(null, "Move Top 1");
        String top2 = createNode(null, "Move Top 2");
        String sub = createNode(top1, "Move Sub");
        String grp = createNode(sub, "Move Group");
        String toolSlug = "move-tool-" + UUID.randomUUID().toString().substring(0, 8);
        String toolId =
                admOk(
                                "tools",
                                "{\"name\":\"Move tool\",\"slug\":\"" + toolSlug + "\",\"subcategoryId\":\"" + sub + "\",\"groupId\":\"" + grp + "\"}")
                        .path("id")
                        .asText();
        // depth: sub (with a group below) cannot become a group
        assertThat(admStatus("categories/move", "{\"id\":\"" + sub + "\",\"newParentId\":\"" + top2 + "\"}"))
                .isEqualTo(200);
        JsonNode t = admOk("categories/tools/list", "{\"nodeId\":\"" + top2 + "\"}");
        assertThat(t.path("content")).hasSize(1);
        assertThat(t.path("content").get(0).path("categorySlug").asText())
                .isEqualTo(admOk("categories/get", "{\"id\":\"" + top2 + "\"}").path("category").path("slug").asText());
        assertThat(admOk("categories/tools/list", "{\"nodeId\":\"" + top1 + "\"}").path("content")).isEmpty();
        // a node cannot move into its own subtree
        assertThat(admStatus("categories/move", "{\"id\":\"" + top2 + "\",\"newParentId\":\"" + grp + "\"}"))
                .isEqualTo(422);
        // top2 (with sub and group below) cannot go below top1's... it would be level 3
        String sub1 = createNode(top1, "Move Sub 1");
        assertThat(admStatus("categories/move", "{\"id\":\"" + top2 + "\",\"newParentId\":\"" + sub1 + "\"}"))
                .isEqualTo(422);
        // a subcategory moved to the top level promotes its groups to subcategories
        JsonNode promoted = admOk("categories/move", "{\"id\":\"" + sub + "\"}");
        assertThat(promoted.path("level").asInt()).isZero();
        JsonNode inPromoted = admOk("categories/tools/list", "{\"nodeId\":\"" + sub + "\"}");
        assertThat(inPromoted.path("content").get(0).path("subcategorySlug").asText())
                .isEqualTo(admOk("categories/get", "{\"id\":\"" + grp + "\"}").path("category").path("slug").asText());
        // tools sitting directly in a subcategory would be left directly in a category: refused
        String loose = "move-loose-" + UUID.randomUUID().toString().substring(0, 8);
        String looseId = admOk("tools", "{\"name\":\"Loose tool\",\"slug\":\"" + loose + "\",\"subcategoryId\":\"" + sub1 + "\"}").path("id").asText();
        assertThat(admStatus("categories/move", "{\"id\":\"" + sub1 + "\"}")).isEqualTo(422);
        mvc.perform(admin(org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete("/api/v1/admin/tools/" + looseId)))
                .andExpect(status().isOk());
        // position
        JsonNode moved = admOk("categories/move", "{\"id\":\"" + sub + "\",\"newParentId\":\"" + top1 + "\",\"position\":1}");
        assertThat(moved.path("level").asInt()).isEqualTo(1);
        assertThat(moved.path("sortOrder").asInt()).isEqualTo(1);
        assertThat(moved.path("parentId").asText()).isEqualTo(top1);
        // cleanup
        mvc.perform(admin(org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete("/api/v1/admin/tools/" + toolId)))
                .andExpect(status().isOk());
        for (String id : List.of(grp, sub, sub1, top1, top2)) admOk("categories/delete", "{\"id\":\"" + id + "\"}");
    }

    @Test
    void toolMoveLinkUnlinkAndCounts() throws Exception {
        String top = createNode(null, "Link Top");
        String subA = createNode(top, "Link A");
        String subB = createNode(top, "Link B");
        String toolId = toolIdOf("hash-generator");
        // link into subA; counts include the linked tool (inactive nodes have no usable tools but the
        // admin tree still counts active tools)
        JsonNode links = admOk("categories/tools/link", "{\"toolId\":\"" + toolId + "\",\"nodeId\":\"" + subA + "\"}");
        assertThat(links.path("links")).hasSize(3); // security-privacy, Nginx security + the new one
        assertThat(admStatus("categories/tools/link", "{\"toolId\":\"" + toolId + "\",\"nodeId\":\"" + subA + "\"}"))
                .isEqualTo(409);
        // its own node is refused
        assertThat(admStatus("categories/tools/link", "{\"toolId\":\"" + toolId + "\",\"nodeId\":\"" + idOf("security-tools") + "\"}"))
                .isEqualTo(409);
        JsonNode inA = admOk("categories/tools/list", "{\"nodeId\":\"" + subA + "\"}");
        assertThat(inA.path("content")).hasSize(1);
        assertThat(inA.path("content").get(0).path("linked").asBoolean()).isTrue();
        assertThat(find(admOk("categories/tree", "{}"), subASlug(subA)).path("plannedTools").asInt()).isEqualTo(1);
        JsonNode groups = body(mvc.perform(get("/api/v1/public/categories/" + subASlug(top) + "/groups"))
                .andExpect(status().isOk()).andReturn()).path("data");
        assertThat(find(groups, subASlug(subA)).path("plannedTools").asInt()).isEqualTo(1);
        // nodes that still have linked tools cannot be deleted
        assertThat(admStatus("categories/delete", "{\"id\":\"" + subA + "\"}")).isEqualTo(409);
        JsonNode after = admOk("categories/tools/unlink", "{\"toolId\":\"" + toolId + "\",\"nodeId\":\"" + subA + "\"}");
        assertThat(after.path("links")).hasSize(2);
        assertThat(admStatus("categories/tools/unlink", "{\"toolId\":\"" + toolId + "\",\"nodeId\":\"" + subA + "\"}"))
                .isEqualTo(404);
        assertThat(admOk("categories/tools/link", "{\"toolId\":\"" + toolId + "\",\"nodeId\":\"" + subA + "\"}")
                .path("links")).hasSize(3);
        admOk("categories/tools/unlink", "{\"toolId\":\"" + toolId + "\",\"nodeId\":\"" + subA + "\"}");
        // move the primary placement and move it back
        String original = idOf("security-tools");
        JsonNode moved = admOk("categories/tools/move", "{\"toolId\":\"" + toolId + "\",\"subcategoryId\":\"" + subB + "\"}");
        assertThat(moved.path("subcategorySlug").asText()).isEqualTo(subASlug(subB));
        assertThat(moved.path("groupSlug").isMissingNode()).isTrue();
        // a category is not a valid placement
        assertThat(admStatus("categories/tools/move", "{\"toolId\":\"" + toolId + "\",\"subcategoryId\":\"" + top + "\"}"))
                .isEqualTo(422);
        JsonNode back = admOk("categories/tools/move", "{\"toolId\":\"" + toolId + "\",\"subcategoryId\":\"" + original + "\"}");
        assertThat(back.path("path").asText()).isEqualTo("developer-tools/security-tools");
        for (String id : List.of(subA, subB, top)) admOk("categories/delete", "{\"id\":\"" + id + "\"}");
    }

    private String subASlug(String id) throws Exception {
        return admOk("categories/get", "{\"id\":\"" + id + "\"}").path("category").path("slug").asText();
    }

    @Test
    void disabledSubcategoryHidesItsToolsAndNode() throws Exception {
        String id = idOf("color-tools");
        admOk("categories/update", "{\"id\":\"" + id + "\",\"status\":\"DISABLED\"}");
        try {
            assertThat(find(pub("categories/tree", "{}"), "color-tools")).isNull();
            assertThat(pub("tools/all", "{\"subcategorySlug\":\"color-tools\"}").path("totalElements").asInt()).isZero();
            mvc.perform(
                            post("/api/v1/public/categories/node")
                                    .contentType(MediaType.APPLICATION_JSON)
                                    .content("{\"path\":[\"developer-tools\",\"color-tools\"]}"))
                    .andExpect(status().isNotFound());
        } finally {
            admOk("categories/update", "{\"id\":\"" + id + "\",\"status\":\"ACTIVE\"}");
        }
        assertThat(find(pub("categories/tree", "{}"), "color-tools")).isNotNull();
    }

    @Test
    void categoryAdminCallsRequireAdmin() throws Exception {
        for (String p : List.of("tree", "all", "get", "create", "update", "delete", "reorder", "move", "tools/move", "tools/link", "tools/unlink", "tools/list")) {
            mvc.perform(post("/api/v1/admin/categories/" + p).contentType(MediaType.APPLICATION_JSON).content("{}"))
                    .andExpect(status().isUnauthorized());
            mvc.perform(
                            bearer(post("/api/v1/admin/categories/" + p), newUser().get("token"))
                                    .contentType(MediaType.APPLICATION_JSON)
                                    .content("{}"))
                    .andExpect(status().isForbidden());
        }
        // bad bodies
        assertThat(admStatus("categories/create", "{}")).isEqualTo(400);
        assertThat(admStatus("categories/create", "{\"name\":\"x\",\"slug\":\"Bad Slug\"}")).isEqualTo(400);
        assertThat(admStatus("categories/get", "{}")).isEqualTo(400);
        assertThat(admStatus("categories/move", "{\"id\":\"" + UUID.randomUUID() + "\"}")).isEqualTo(404);
    }

    // ───────────── Nginx Tools (V57) ─────────────

    @Autowired private com.shadowtools.features.masterdata.component.ClientManifestService manifest;

    @Test
    void nginxSubcategoryMatchesTheToolManifest() throws Exception {
        java.nio.file.Path file = java.nio.file.Path.of("../../docs/nginx-tools-manifest.json").normalize();
        JsonNode m = json.readTree(java.nio.file.Files.readString(file));
        Map<String, Integer> perGroup = new java.util.LinkedHashMap<>();
        m.path("tools").forEach(t -> perGroup.merge(t.path("groupSlug").asText(), 1, Integer::sum));

        JsonNode nginx = find(admOk("categories/tree", "{}"), "nginx-tools");
        assertThat(nginx.path("path").asText()).isEqualTo("developer-tools/nginx-tools");
        assertThat(nginx.path("childCount").asInt()).isEqualTo(perGroup.size());
        assertThat(nginx.path("plannedTools").asInt()).isEqualTo(m.path("tools").size() + m.path("reusedExisting").size());
        for (JsonNode g : nginx.path("children")) {
            String slug = g.path("slug").asText();
            assertThat(perGroup).containsKey(slug);
            assertThat(g.path("toolCount").asInt() >= 0).isTrue();
            assertThat(
                            jdbc.queryForObject(
                                    "select count(*) from tool_definitions t join tool_categories c on c.id ="
                                            + " t.group_id where c.slug = ? and not t.is_deleted",
                                    Integer.class,
                                    slug))
                    .isEqualTo(perGroup.get(slug));
        }
        // every manifest tool exists with its order, slug and group; ready exactly when its engine ships
        for (JsonNode t : m.path("tools")) {
            Map<String, Object> row =
                    jdbc.queryForMap(
                            "select t.sort_order, t.status, t.strategy, t.engine_code, t.published, t.enabled, g.slug as g, s.slug as s,"
                                    + " d.slug as d from tool_definitions t join tool_categories g on g.id = t.group_id join"
                                    + " tool_categories s on s.id = t.subcategory_id join tool_categories d on d.id = t.category_id"
                                    + " where t.slug = ?",
                            t.path("slug").asText());
            assertThat(((Number) row.get("sort_order")).intValue()).isEqualTo(t.path("order").asInt());
            assertThat(row.get("g")).isEqualTo(t.path("groupSlug").asText());
            assertThat(row.get("s")).isEqualTo("nginx-tools");
            assertThat(row.get("d")).isEqualTo("developer-tools");
            assertThat(row.get("strategy")).isEqualTo("CLIENT_SIDE");
            assertThat(row.get("engine_code")).isEqualTo(t.path("slug").asText());
            boolean ready = manifest.isAvailable(t.path("slug").asText());
            assertThat(row.get("status")).as(t.path("slug").asText()).isEqualTo(ready ? "READY" : "ENGINE_UNAVAILABLE");
        }
        // reused tools are linked, never duplicated
        assertThat(jdbc.queryForObject("select count(*) from tool_definitions where slug in ('nginx-regex-tester-copy','nginx-cors-generic')", Integer.class)).isZero();
        JsonNode node =
                pub("categories/node", "{\"path\":[\"developer-tools\",\"nginx-tools\",\"testing-and-diagnostics\"],\"pageSize\":100}");
        Set<String> slugs = new HashSet<>();
        node.path("tools").path("content").forEach(t -> slugs.add(t.path("slug").asText()));
        assertThat(slugs).contains("regex-tester");
        assertThat(node.path("tools").path("content").toString()).contains("\"linked\":true");
    }
}
