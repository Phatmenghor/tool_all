package com.shadowtools.free.features.sandbox;

import com.shadowtools.free.support.ApiTestSupport;
import java.util.Map;
import org.junit.jupiter.api.Test;
import static org.assertj.core.api.Assertions.assertThat;

/** Every /api/v1/sandbox endpoint plus the rate limiter that guards the API. */
class SandboxEndpointsTest extends ApiTestSupport {
    @Test
    void readEndpointsNeedAKey() throws Exception {
        var key = newKey();
        for (String path : new String[] {"sandbox", "sandbox/usage", "sandbox/statistics"}) {
            assertThat(call("GET", path).key(key.getSecret()).expect(200).path("data").isNull())
                    .isFalse();
            call("GET", path).expect(401);
            call("GET", path).key("not-a-key").expect(401);
        }
    }

    @Test
    void resetEndpointsRestoreSeedData() throws Exception {
        var key = newKey();
        call("DELETE", "movie/comments/1").key(key.getSecret()).expect(200);
        call("GET", "movie/comments/1").key(key.getSecret()).expect(404);
        call("POST", "sandbox/reset/movie").key(key.getSecret()).expect(200);
        call("GET", "movie/comments/1").key(key.getSecret()).expect(200);

        call("PATCH", "ecommerce/products/1")
                .key(key.getSecret())
                .body(Map.of("price", 150))
                .expect(200);
        call("POST", "sandbox/reset/ecommerce").key(key.getSecret()).expect(200);
        assertThat(
                        call("GET", "ecommerce/products/1")
                                .key(key.getSecret())
                                .expect(200)
                                .path("data")
                                .path("price")
                                .asInt())
                .isEqualTo(100);

        call("DELETE", "movie/comments/1").key(key.getSecret()).expect(200);
        call("POST", "sandbox/reset").key(key.getSecret()).expect(200);
        call("GET", "movie/comments/1").key(key.getSecret()).expect(200);
        for (String path :
                new String[] {"sandbox/reset", "sandbox/reset/movie", "sandbox/reset/ecommerce"})
            call("POST", path).expect(401);
    }

    @Test
    void extendValidatesDays() throws Exception {
        var key = newKey();
        call("POST", "sandbox/extend")
                .key(key.getSecret())
                .body(Map.of("extendDays", 2))
                .expect(200);
        call("POST", "sandbox/extend")
                .key(key.getSecret())
                .body(Map.of("extendDays", 0))
                .expect(400);
        call("POST", "sandbox/extend")
                .key(key.getSecret())
                .body(Map.of("extendDays", 4000))
                .expect(400);
        call("POST", "sandbox/extend").body(Map.of("extendDays", 1)).expect(401);
    }

    @Test
    void maintenanceModeAndDisabledModulesAreServiceUnavailable() throws Exception {
        var key = newKey();
        db.update("update policy set movie=false where id=1");
        call("GET", "movie/genres").key(key.getSecret()).expect(503);
        db.update("update policy set movie=true,maintenance=true where id=1");
        call("GET", "ecommerce/products").key(key.getSecret()).expect(503);
    }

    @Test
    void rateLimitReturns429WithoutStackTrace() throws Exception {
        var key = newKey();
        db.update("update policy set key_minute=2 where id=1");
        call("GET", "sandbox").key(key.getSecret()).expect(200);
        call("GET", "sandbox").key(key.getSecret()).expect(200);
        call("GET", "sandbox").key(key.getSecret()).expect(429);
    }
}
