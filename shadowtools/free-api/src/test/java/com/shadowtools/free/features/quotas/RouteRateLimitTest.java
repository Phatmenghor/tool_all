package com.shadowtools.free.features.quotas;

import com.shadowtools.free.support.ApiTestSupport;
import org.junit.jupiter.api.Test;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.head;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

class RouteRateLimitTest extends ApiTestSupport {
    @DynamicPropertySource
    static void configureBudget(DynamicPropertyRegistry registry) {
        String rule = "app.rate-limits.routes[GET /api/v1/movie/movies/{id}]";
        registry.add(rule + ".requests", () -> 1);
        registry.add(rule + ".seconds", () -> 86400);
    }

    @Test
    void headAndGetShareOneBudgetAcrossIds() throws Exception {
        String movies = "/api/v1/movie/movies";
        String key = newKey().getSecret();
        mvc.perform(get(movies + "/1").header("X-API-Key", key)).andExpect(status().isOk());
        mvc.perform(head(movies + "/2").header("X-API-Key", key))
                .andExpect(status().isTooManyRequests());
        mvc.perform(get(movies).header("X-API-Key", key)).andExpect(status().isOk());
    }
}
