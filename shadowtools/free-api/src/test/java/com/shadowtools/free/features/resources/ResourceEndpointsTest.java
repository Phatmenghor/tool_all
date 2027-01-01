package com.shadowtools.free.features.resources;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.node.ObjectNode;
import com.shadowtools.free.support.ApiTestSupport;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.TreeMap;
import java.util.TreeSet;
import java.util.stream.Stream;
import org.junit.jupiter.api.DynamicTest;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.TestFactory;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Qualifier;
import org.springframework.web.bind.annotation.RequestMethod;
import org.springframework.web.servlet.mvc.method.RequestMappingInfo;
import org.springframework.web.servlet.mvc.method.annotation.RequestMappingHandlerMapping;
import static org.assertj.core.api.Assertions.assertThat;
import static org.junit.jupiter.api.DynamicTest.dynamicTest;

/**
 * Covers the users, roles, ecommerce and movie controllers. The routes come from the live handler
 * mapping, so a new controller endpoint is exercised automatically: every CRUD resource runs the
 * full lifecycle, and every other route must answer for a key and reject a missing one.
 */
class ResourceEndpointsTest extends ApiTestSupport {
    private static final String API = "/api/v1/";
    private static final List<String> OTHER_MODULES =
            List.of("api-keys", "auth", "files", "random", "sandbox");

    @Autowired
    @Qualifier("requestMappingHandlerMapping")
    RequestMappingHandlerMapping mapping;

    /** method + path (without the /api/v1/ prefix) of every resource route. */
    List<String[]> routes() {
        var result = new ArrayList<String[]>();
        for (RequestMappingInfo info : mapping.getHandlerMethods().keySet()) {
            for (String pattern : info.getPathPatternsCondition().getPatternValues()) {
                if (!pattern.startsWith(API)) continue;
                String path = pattern.substring(API.length());
                if (OTHER_MODULES.stream()
                        .anyMatch(m -> path.equals(m) || path.startsWith(m + "/"))) continue;
                for (RequestMethod method : info.getMethodsCondition().getMethods())
                    result.add(new String[] {method.name(), path});
            }
        }
        return result;
    }

    /** Base paths that expose the seven CRUD routes. */
    List<String> crudBases() {
        var deletes = new TreeSet<String>();
        routes().stream()
                .filter(r -> r[0].equals("DELETE") && r[1].endsWith("/{id}"))
                .forEach(r -> deletes.add(r[1].replace("/{id}", "")));
        return new ArrayList<>(deletes);
    }

    @Test
    void routeInventoryIsComplete() {
        assertThat(crudBases())
                .hasSize(27)
                .contains("users", "roles", "ecommerce/products", "movie/movies");
        assertThat(routes().size()).isGreaterThan(200);
    }

    @TestFactory
    Stream<DynamicTest> crudLifecycleForEveryResource() throws Exception {
        var key = newKey().getSecret();
        return crudBases().stream().map(base -> dynamicTest(base, () -> lifecycle(base, key)));
    }

    void lifecycle(String base, String key) throws Exception {
        JsonNode all = call("GET", base + "/all").key(key).expect(200);
        assertThat(all.path("total").asInt()).isEqualTo(all.path("data").size()).isPositive();
        assertThat(
                        call("GET", base)
                                .key(key)
                                .expect(200)
                                .path("pagination")
                                .path("totalElements")
                                .asInt())
                .isEqualTo(all.path("total").asInt());
        assertThat(
                        call("GET", base + "/all?search=zzzzzzzz")
                                .key(key)
                                .expect(200)
                                .path("total")
                                .asInt())
                .isZero();
        call("GET", base + "?fields=password").key(key).expect(400);
        call("GET", base + "/9999999").key(key).expect(404);
        // E-commerce and Movie take a call without a key into the shared sandbox; the rest refuse it
        boolean shared = base.startsWith("ecommerce/") || base.startsWith("movie/");
        call("POST", base).body(Map.of()).expect(shared ? 400 : 401);
        call("POST", base).key(key).body(Map.of()).expect(400);

        ObjectNode row = call("GET", base + "/1").key(key).expect(200).path("data").deepCopy();
        for (String field : List.of("id", "createdAt", "updatedAt")) row.remove(field);
        row.put("name", "Fixture");
        for (String field : List.of("username", "code", "email"))
            if (row.has(field))
                row.put(field, field.equals("email") ? "fixture@example.com" : "fixture");
        var names = new ArrayList<String>();
        row.fieldNames().forEachRemaining(names::add);
        for (String field : names)
            if (field.endsWith("Id")) {
                ObjectNode broken = row.deepCopy();
                broken.put(field, 999999);
                call("POST", base).key(key).body(broken).expect(422);
            }

        JsonNode item = call("POST", base).key(key).body(row).expect(201).path("data");
        String tail = base + "/" + item.path("id").asLong();
        assertThat(call("GET", tail).key(key).expect(200).path("data")).isEqualTo(item);
        assertThat(
                        call("PUT", tail)
                                .key(key)
                                .body(withName(row, "Changed"))
                                .expect(200)
                                .path("data")
                                .path("name")
                                .asText())
                .isEqualTo("Changed");
        call("PATCH", tail).key(key).body(Map.of("description", "Test")).expect(200);
        assertThat(call("GET", tail).key(key).expect(200).path("data").path("description").asText())
                .isEqualTo("Test");
        call("PUT", shared ? base + "/9999999" : tail).body(row).expect(shared ? 404 : 401);
        call("PATCH", base + "/9999999").key(key).body(Map.of("description", "x")).expect(404);
        call("DELETE", base + "/9999999").key(key).expect(404);
        call("DELETE", shared ? base + "/9999999" : tail).expect(shared ? 404 : 401);
        call("DELETE", tail).key(key).expect(200);
        call("GET", tail).key(key).expect(404);
    }

    static ObjectNode withName(ObjectNode row, String name) {
        ObjectNode copy = row.deepCopy();
        copy.put("name", name);
        return copy;
    }

    @TestFactory
    Stream<DynamicTest> everyOtherRouteAnswersForAKeyAndRejectsAMissingOne() throws Exception {
        var key = newKey().getSecret();
        var crud = crudBases();
        var tests = new TreeMap<String, DynamicTest>();
        for (String[] route : routes()) {
            boolean crudRoute =
                    crud.stream()
                            .anyMatch(
                                    b ->
                                            route[1].equals(b)
                                                    || route[1].equals(b + "/all")
                                                    || route[1].equals(b + "/{id}"));
            if (crudRoute) continue;
            String path = route[1].replace("{id}", "1");
            boolean get = route[0].equals("GET");
            Map<String, Object> body = Map.of("cartId", 1, "code", "SAVE1", "extendDays", 1);
            tests.put(
                    route[0] + " " + route[1],
                    dynamicTest(
                            route[0] + " " + route[1],
                            () -> {
                                var ok = call(route[0], path).key(key);
                                if (!get) ok.body(body);
                                ok.expect(path.endsWith("checkout") ? 201 : 200);
                                boolean shared = path.startsWith("ecommerce/") || path.startsWith("movie/");
                                if (!get && !shared) call(route[0], path).body(body).expect(401);
                            }));
        }
        return tests.values().stream();
    }

    @Test
    void validationAndConflictRulesAreReported() throws Exception {
        var key = newKey().getSecret();
        call("PATCH", "ecommerce/products/1").key(key).body(Map.of("price", -1)).expect(400);
        call("DELETE", "roles/1").key(key).expect(409);
        call("PATCH", "users/1").key(key).body(Map.of("roleId", 2)).expect(409);
        for (String path : List.of("users", "roles")) call("GET", path).expect(401);
    }

    @Test
    void callsWithoutAKeyShareOneSandboxThatPersonalKeysDoNotSee() throws Exception {
        var id = call("POST", "ecommerce/brands").body(Map.of("name", "Shared brand")).expect(201).path("data").path("id").asLong();

        assertThat(call("GET", "ecommerce/brands/" + id).expect(200).path("data").path("name").asText())
                .isEqualTo("Shared brand");
        call("GET", "ecommerce/brands/" + id).key(newKey().getSecret()).expect(404);
        call("POST", "auth/register")
                .body(Map.of("username", "shared_user", "email", "shared@example.com", "password", "practice-password-1"))
                .expect(401);
        call("DELETE", "ecommerce/brands/" + id).expect(200);
    }

    @Test
    void dashboardSummariesMatchResourceCounts() throws Exception {
        var key = newKey().getSecret();
        JsonNode movie = call("GET", "movie/dashboard/summary").key(key).expect(200).path("data");
        assertThat(movie.path("movies").asInt())
                .isEqualTo(
                        call("GET", "movie/movies/all").key(key).expect(200).path("total").asInt());
        JsonNode shop =
                call("GET", "ecommerce/dashboard/summary").key(key).expect(200).path("data");
        assertThat(shop.path("products").asInt())
                .isEqualTo(
                        call("GET", "ecommerce/products/all")
                                .key(key)
                                .expect(200)
                                .path("total")
                                .asInt());
    }

    @Test
    void paginationReportsPageFlags() throws Exception {
        var key = newKey().getSecret();
        JsonNode page =
                call("GET", "ecommerce/products?page=2&size=5&sort=id&order=desc&fields=id")
                        .key(key)
                        .expect(200);
        assertThat(page.path("data")).hasSize(5);
        assertThat(page.path("pagination").path("hasPrevious").asBoolean()).isTrue();
        assertThat(page.path("pagination").path("first").asBoolean()).isFalse();
    }
}
