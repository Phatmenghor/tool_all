package com.shadowtools.shared.ratelimit;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.anyList;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;
import static org.mockito.Mockito.withSettings;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.shadowtools.config.RateLimitProperties;
import java.util.Map;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.mockito.ArgumentMatchers;
import org.springframework.data.redis.RedisConnectionFailureException;
import org.springframework.data.redis.core.StringRedisTemplate;
import org.springframework.data.redis.core.script.RedisScript;
import org.springframework.mock.web.MockFilterChain;
import org.springframework.mock.web.MockHttpServletRequest;
import org.springframework.mock.web.MockHttpServletResponse;

class RateLimitFilterTest {
    private static final String LOGIN_PATH = "/api/v1/auth/login";
    private RateLimitFilter filter;

    @BeforeEach
    void setUp() {
        RateLimitProperties properties = new RateLimitProperties();
        RateLimitProperties.Rule rule = new RateLimitProperties.Rule();
        rule.setSeconds(60);
        rule.setRequests(2);
        properties.setFallback(rule);
        properties.setRoutes(Map.of("POST " + LOGIN_PATH, rule));
        StringRedisTemplate redis = mock(StringRedisTemplate.class, withSettings().stubOnly());
        when(redis.execute(ArgumentMatchers.<RedisScript<Long>>any(), anyList(), anyString()))
                .thenThrow(new RedisConnectionFailureException("test outage"));
        filter = new RateLimitFilter(properties, new ObjectMapper().findAndRegisterModules(), redis);
    }

    @Test
    void loginKeepsItsPerClientLimitDuringRedisOutage() throws Exception {
        assertThat(login("192.0.2.1")).isEqualTo(200);
        assertThat(login("192.0.2.1")).isEqualTo(200);
        assertThat(login("192.0.2.1")).isEqualTo(429);
        assertThat(login("192.0.2.2")).isEqualTo(200);
    }

    @Test
    void reachingCapacityDoesNotEvictExistingClientBudgets() throws Exception {
        String first = "2001:db8::1";
        assertThat(login(first)).isEqualTo(200);
        assertThat(login(first)).isEqualTo(200);
        for (int i = 2; i <= RateLimitFilter.MAX_LOCAL_LOGIN_CLIENTS; i++) {
            assertThat(login("2001:db8::" + Integer.toHexString(i))).isEqualTo(200);
        }
        assertThat(login("2001:db8::ffff")).isEqualTo(429);
        assertThat(login(first)).isEqualTo(429);
    }

    @Test
    void everyOtherRouteKeepsItsLimitDuringRedisOutage() throws Exception {
        assertThat(call("GET", "/api/v1/public/sitemap", "192.0.2.1")).isEqualTo(200);
        assertThat(call("GET", "/api/v1/public/sitemap", "192.0.2.1")).isEqualTo(200);
        assertThat(call("GET", "/api/v1/public/sitemap", "192.0.2.1")).isEqualTo(429);
        assertThat(call("GET", "/api/v1/public/sitemap", "192.0.2.2")).isEqualTo(200);
        assertThat(login("192.0.2.1")).isEqualTo(200);
    }

    @Test
    void floodingOtherRoutesLeavesSignInSlotsFree() throws Exception {
        for (int i = 0; i < RateLimitFilter.MAX_LOCAL_REQUEST_KEYS; i++) {
            call("GET", "/api/v1/public/sitemap", "client-" + i);
        }
        assertThat(call("GET", "/api/v1/public/sitemap", "one-too-many")).isEqualTo(429);
        assertThat(login("192.0.2.9")).isEqualTo(200);
    }

    private int login(String client) throws Exception {
        return call("POST", LOGIN_PATH, client);
    }

    private int call(String method, String path, String client) throws Exception {
        MockHttpServletRequest request = new MockHttpServletRequest(method, path);
        request.setRemoteAddr(client);
        MockHttpServletResponse response = new MockHttpServletResponse();
        filter.doFilter(request, response, new MockFilterChain());
        return response.getStatus();
    }
}
