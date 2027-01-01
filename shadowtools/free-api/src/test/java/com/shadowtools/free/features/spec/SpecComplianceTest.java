package com.shadowtools.free.features.spec;

import com.fasterxml.jackson.databind.JsonNode;
import com.shadowtools.free.support.ApiTestSupport;
import java.util.Map;
import org.junit.jupiter.api.Test;
import static org.assertj.core.api.Assertions.assertThat;

/** Checks the published behaviour of the playground: data isolation, query params, messages. */
class SpecComplianceTest extends ApiTestSupport {

    @Test
    void defaultSampleDataSizesAreStable() throws Exception {
        String key = newKey().getSecret();
        call("GET", "users/all").expect(401); // users are private: a key is required
        assertThat(call("GET", "users/all").key(key).expect(200).path("total").asInt())
                .isEqualTo(100);
        assertThat(call("GET", "ecommerce/products/all").expect(200).path("total").asInt())
                .isEqualTo(1000);
        assertThat(call("GET", "movie/movies/all").expect(200).path("total").asInt())
                .isEqualTo(500);
        assertThat(call("GET", "movie/comments/all").expect(200).path("total").asInt())
                .isEqualTo(1000);
    }

    @Test
    void listMessagesAndPaginationBlockFollowTheEnvelope() throws Exception {
        JsonNode page = call("GET", "ecommerce/products?page=2&size=20").expect(200);
        assertThat(page.path("message").asText()).isEqualTo("Products retrieved successfully");
        assertThat(page.path("code").asInt()).isEqualTo(200);
        assertThat(page.path("data")).hasSize(20);
        JsonNode p = page.path("pagination");
        assertThat(p.path("page").asInt()).isEqualTo(2);
        assertThat(p.path("totalElements").asInt()).isEqualTo(1000);
        assertThat(p.path("totalPages").asInt()).isEqualTo(50);
        assertThat(p.path("first").asBoolean()).isFalse();
        assertThat(p.path("hasNext").asBoolean()).isTrue();
        assertThat(p.path("hasPrevious").asBoolean()).isTrue();
        assertThat(call("GET", "ecommerce/products/1").expect(200).path("message").asText())
                .isEqualTo("Product retrieved successfully");
        call("GET", "ecommerce/products?size=3").expect(400);
        call("GET", "ecommerce/products?page=0").expect(400);
    }

    @Test
    void searchFilterSortAndFieldSelectionWorkTogether() throws Exception {
        JsonNode rows =
                call("GET", "ecommerce/products?minPrice=10&maxPrice=500&sort=price&order=desc&size=5&fields=id,name,price")
                        .expect(200)
                        .path("data");
        assertThat(rows).hasSize(5);
        double previous = Double.MAX_VALUE;
        for (JsonNode row : rows) {
            assertThat(row.size()).isEqualTo(3);
            assertThat(row.path("price").asDouble()).isBetween(10.0, 500.0).isLessThanOrEqualTo(previous);
            previous = row.path("price").asDouble();
        }
        call("GET", "ecommerce/products/all?search=zzzz-no-match-zzzz")
                .expect(200)
                .path("data")
                .isEmpty();
        call("GET", "ecommerce/products?fields=password").expect(400);
        call("GET", "ecommerce/products?sort=nope").expect(400);
        call("GET", "ecommerce/orders?startDate=2020-01-01&endDate=2099-12-31&size=5").key(newKey().getSecret()).expect(200);
    }

    @Test
    void usersNeverExposePasswords() throws Exception {
        String key = newKey().getSecret();
        String text = call("GET", "users/all").key(key).expect(200).toString().toLowerCase();
        assertThat(text).doesNotContain("password");
        call("GET", "users?fields=password").key(key).expect(400);
    }

    @Test
    void twoKeysSeeOnlyTheirOwnChangesAndGuestsSeeTheDefaults() throws Exception {
        var a = newKey();
        var b = newKey();
        call("PATCH", "ecommerce/products/1").key(a.getSecret()).body(Map.of("name", "Gaming Headphones", "price", 150)).expect(200);
        call("PATCH", "ecommerce/products/1").key(b.getSecret()).body(Map.of("name", "Bluetooth Headphones", "price", 80)).expect(200);
        assertThat(name("1", null)).isEqualTo("Wireless Headphones");
        assertThat(name("1", a.getSecret())).isEqualTo("Gaming Headphones");
        assertThat(name("1", b.getSecret())).isEqualTo("Bluetooth Headphones");
        // A deleted default record stays hidden for that key only
        long banner = firstBanner();
        call("DELETE", "ecommerce/banners/" + banner).key(a.getSecret()).expect(200);
        call("GET", "ecommerce/banners/" + banner).key(a.getSecret()).expect(404);
        call("GET", "ecommerce/banners/" + banner).key(b.getSecret()).expect(200);
        call("GET", "ecommerce/banners/" + banner).expect(200);
        // records created by one key do not exist for the other
        long created = call("POST", "ecommerce/brands").key(a.getSecret()).body(Map.of("name", "Mine")).expect(201).path("data").path("id").asLong();
        call("GET", "ecommerce/brands/" + created).key(a.getSecret()).expect(200);
        call("GET", "ecommerce/brands/" + created).key(b.getSecret()).expect(404);
        call("GET", "ecommerce/brands/" + created).expect(404);
        // a reset brings the defaults back for that key only
        call("POST", a.path() + "/reset").owner(a.getOwner()).expect(200);
        assertThat(name("1", a.getSecret())).isEqualTo("Wireless Headphones");
        assertThat(name("1", b.getSecret())).isEqualTo("Bluetooth Headphones");
    }

    @Test
    void writesNeedAKeyAndInvalidBodiesReportTheField() throws Exception {
        // E-commerce and Movie writes use the shared sandbox without a key; roles and users still need one
        JsonNode missing = call("POST", "roles").body(Map.of("name", "x", "code", "X")).expect(401);
        assertThat(missing.path("errorCode").asText()).isEqualTo("API_KEY_REQUIRED");
        var key = newKey();
        JsonNode bad = call("POST", "ecommerce/brands").key(key.getSecret()).body(Map.of("bogus", "x")).expect(400);
        assertThat(bad.path("message").asText()).isEqualTo("Validation failed");
        assertThat(bad.path("errors").get(0).path("field").asText()).isEqualTo("bogus");
    }

    @Test
    void keysDefaultToSevenDaysAndCanBeExtended() throws Exception {
        var key = newKey();
        JsonNode data = call("GET", key.path()).owner(key.getOwner()).expect(200).path("data");
        assertThat(data.path("remainingHours").asLong()).isBetween(166L, 168L);
        assertThat(data.path("status").asText()).isEqualTo("ACTIVE");
        JsonNode extended = call("POST", key.path() + "/extend").owner(key.getOwner()).body(Map.of("extendDays", 7)).expect(200).path("data");
        assertThat(extended.path("remainingHours").asLong()).isBetween(334L, 336L);
    }

    @Test
    void regeneratingAKeyKeepsItsData() throws Exception {
        var key = newKey();
        call("PATCH", "ecommerce/products/2").key(key.getSecret()).body(Map.of("name", "Kept")).expect(200);
        String fresh = call("POST", key.path() + "/regenerate").owner(key.getOwner()).expect(200).path("data").path("secret").asText();
        assertThat(name("2", fresh)).isEqualTo("Kept");
    }

    @Test
    void randomMediaEndpointsRespondAndRejectAbsurdSizes() throws Exception {
        for (String path : new String[] {"avatar", "image", "product-image", "movie-poster", "movie-cover", "video", "trailer", "banner"}) {
            call("GET", "random/" + path).expect(200);
        }
        call("GET", "random/avatar?count=100000").expect(400);
        call("GET", "random/image?width=100000&height=100000").expect(400);
    }

    @Test
    void sandboxEndpointsReportUsageAndReset() throws Exception {
        var key = newKey();
        call("GET", "sandbox").key(key.getSecret()).expect(200);
        call("GET", "sandbox/usage").key(key.getSecret()).expect(200);
        call("GET", "sandbox/statistics").key(key.getSecret()).expect(200);
        call("POST", "sandbox/reset/ecommerce").key(key.getSecret()).expect(200);
        call("POST", "sandbox/reset/movie").key(key.getSecret()).expect(200);
        call("POST", "sandbox/reset").key(key.getSecret()).expect(200);
        call("POST", "sandbox/extend").key(key.getSecret()).body(Map.of("extendDays", 1)).expect(200);
    }

    @Test
    void statisticsAndUsageCountEachKeysOwnRequests() throws Exception {
        var key = newKey();
        call("GET", "ecommerce/products/1").key(key.getSecret()).expect(200);
        call("GET", "ecommerce/products/1").key(key.getSecret()).expect(200);
        call("GET", "ecommerce/products/999999").key(key.getSecret()).expect(404);
        call("PATCH", "ecommerce/products/1").key(key.getSecret()).body(Map.of("price", 120)).expect(200);
        JsonNode stats = call("GET", key.path() + "/statistics").owner(key.getOwner()).expect(200).path("data");
        assertThat(stats.path("totalRequests").asLong()).isEqualTo(4);
        assertThat(stats.path("requestsToday").asLong()).isEqualTo(4);
        assertThat(stats.path("successful").asLong()).isEqualTo(3);
        assertThat(stats.path("failed").asLong()).isEqualTo(1);
        assertThat(stats.path("methods").path("GET").asLong()).isEqualTo(3);
        assertThat(stats.path("statuses").path("404").asLong()).isEqualTo(1);
        assertThat(stats.path("topEndpoints").get(0).path("endpoint").asText()).contains("/api/v1/ecommerce/products/{id}");
        assertThat(stats.path("daily")).hasSize(1);
        JsonNode usage = call("GET", key.path() + "/usage").owner(key.getOwner()).expect(200).path("data");
        assertThat(usage.path("records").asInt()).isEqualTo(1);
        assertThat(usage.path("maxUploadBytes").asLong()).isEqualTo(50L * 1024 * 1024);
        JsonNode same = call("GET", "sandbox/statistics").key(key.getSecret()).expect(200).path("data");
        assertThat(same.path("totalRequests").asLong()).isGreaterThanOrEqualTo(4);
        // another owner's key never shows these counts
        var other = newKey();
        assertThat(call("GET", other.path() + "/statistics").owner(other.getOwner()).expect(200).path("data").path("totalRequests").asLong()).isZero();
    }

    private String name(String id, String key) throws Exception {
        var call = call("GET", "ecommerce/products/" + id);
        if (key != null) call.key(key);
        return call.expect(200).path("data").path("name").asText();
    }

    private long firstBanner() throws Exception {
        return call("GET", "ecommerce/banners/all").expect(200).path("data").get(0).path("id").asLong();
    }
}
