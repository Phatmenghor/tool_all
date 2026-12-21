package com.shadowtools.free.features.apikeys;

import com.fasterxml.jackson.databind.JsonNode;
import com.shadowtools.free.support.ApiTestSupport;
import java.util.Map;
import org.junit.jupiter.api.Test;
import static org.assertj.core.api.Assertions.assertThat;

/** Every /api/v1/api-keys endpoint. */
class ApiKeyEndpointsTest extends ApiTestSupport {
    @Test
    void createReturnsSecretOnceAndValidatesName() throws Exception {
        var key = newKey();
        assertThat(key.getSecret()).isNotBlank();
        call("POST", "api-keys").owner(key.getOwner()).body(Map.of("name", " ")).expect(400);
        call("POST", "api-keys").owner(key.getOwner()).expect(400);
        call("POST", "api-keys").body(Map.of("name", "x")).expect(401);
        call("POST", "api-keys")
                .owner(key.getOwner())
                .body(Map.of("name", "x".repeat(101)))
                .expect(400);
    }

    @Test
    void listAndListAllHideSecrets() throws Exception {
        var key = newKey();
        newKey(key.getOwner());
        for (String path : new String[] {"api-keys", "api-keys/all"}) {
            JsonNode data = call("GET", path).owner(key.getOwner()).expect(200).path("data");
            assertThat(data).hasSize(2);
            assertThat(data.toString()).doesNotContain("secret");
        }
        call("GET", "api-keys").expect(401);
    }

    @Test
    void getUsageAndStatisticsAreScopedToTheOwner() throws Exception {
        var key = newKey();
        for (String suffix : new String[] {"", "/usage", "/statistics"}) {
            JsonNode data =
                    call("GET", key.path() + suffix).owner(key.getOwner()).expect(200).path("data");
            assertThat(data.has("secret")).isFalse();
            call("GET", key.path() + suffix).owner("someone-else").expect(404);
            call("GET", key.path() + suffix).expect(401);
        }
        call("GET", "api-keys/999999").owner(key.getOwner()).expect(404);
    }

    @Test
    void putAndPatchRenameAndValidate() throws Exception {
        var key = newKey();
        for (String method : new String[] {"PUT", "PATCH"}) {
            assertThat(
                            call(method, key.path())
                                    .owner(key.getOwner())
                                    .body(Map.of("name", "demo-" + method))
                                    .expect(200)
                                    .path("data")
                                    .path("name")
                                    .asText())
                    .isEqualTo("demo-" + method);
            call(method, key.path())
                    .owner(key.getOwner())
                    .body(Map.of("name", "x".repeat(101)))
                    .expect(400);
            call(method, key.path()).owner("other").body(Map.of("name", "n")).expect(404);
            call(method, key.path()).body(Map.of("name", "n")).expect(401);
        }
    }

    @Test
    void extendValidatesDays() throws Exception {
        var key = newKey();
        JsonNode data =
                call("POST", key.path() + "/extend")
                        .owner(key.getOwner())
                        .body(Map.of("extendDays", 3))
                        .expect(200)
                        .path("data");
        assertThat(data.path("remainingHours").asLong()).isGreaterThanOrEqualTo(238);
        call("POST", key.path() + "/extend")
                .owner(key.getOwner())
                .body(Map.of("extendDays", 0))
                .expect(400);
        call("POST", key.path() + "/extend")
                .owner(key.getOwner())
                .body(Map.of("extendDays", 4000))
                .expect(400);
        call("POST", key.path() + "/extend").body(Map.of("extendDays", 1)).expect(401);
    }

    @Test
    void disableEnableToggleKeyAccess() throws Exception {
        var key = newKey();
        call("POST", key.path() + "/disable").owner(key.getOwner()).expect(200);
        call("GET", "ecommerce/products/1").key(key.getSecret()).expect(401);
        call("POST", key.path() + "/enable").owner(key.getOwner()).expect(200);
        call("GET", "ecommerce/products/1").key(key.getSecret()).expect(200);
        call("POST", key.path() + "/enable").owner("other").expect(404);
    }

    @Test
    void regenerateReplacesTheSecret() throws Exception {
        var key = newKey();
        String fresh =
                call("POST", key.path() + "/regenerate")
                        .owner(key.getOwner())
                        .expect(200)
                        .path("data")
                        .path("secret")
                        .asText();
        assertThat(fresh).isNotEqualTo(key.getSecret());
        call("GET", "ecommerce/products/1").key(key.getSecret()).expect(401);
        call("GET", "ecommerce/products/1").key(fresh).expect(200);
    }

    @Test
    void revokeBlocksTheKeyAndFurtherChanges() throws Exception {
        var key = newKey();
        call("POST", key.path() + "/revoke").owner(key.getOwner()).expect(200);
        call("GET", "ecommerce/products/1").key(key.getSecret()).expect(401);
        call("POST", key.path() + "/extend")
                .owner(key.getOwner())
                .body(Map.of("extendDays", 1))
                .expect(409);
    }

    @Test
    void resetRestoresSeedData() throws Exception {
        var key = newKey();
        call("PATCH", "ecommerce/products/1")
                .key(key.getSecret())
                .body(Map.of("price", 150))
                .expect(200);
        assertThat(
                        call("GET", "ecommerce/products/1")
                                .key(key.getSecret())
                                .expect(200)
                                .path("data")
                                .path("price")
                                .asInt())
                .isEqualTo(150);
        call("POST", key.path() + "/reset").owner(key.getOwner()).expect(200);
        assertThat(
                        call("GET", "ecommerce/products/1")
                                .key(key.getSecret())
                                .expect(200)
                                .path("data")
                                .path("price")
                                .asInt())
                .isEqualTo(100);
    }

    @Test
    void deleteRemovesTheKey() throws Exception {
        var key = newKey();
        call("DELETE", key.path()).owner("other").expect(404);
        call("DELETE", key.path()).expect(401);
        call("DELETE", key.path()).owner(key.getOwner()).expect(200);
        call("GET", key.path()).owner(key.getOwner()).expect(404);
        call("GET", "ecommerce/products/1").key(key.getSecret()).expect(401);
    }

    @Test
    void keyLimitPerOwnerIsEnforced() throws Exception {
        var first = newKey();
        for (int i = 1; i < 5; i++) newKey(first.getOwner());
        call("POST", "api-keys").owner(first.getOwner()).body(Map.of("name", "sixth")).expect(429);
    }
}
