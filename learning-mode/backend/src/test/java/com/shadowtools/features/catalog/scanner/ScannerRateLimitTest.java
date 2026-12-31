package com.shadowtools.features.catalog.scanner;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyList;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.shadowtools.config.RateLimitProperties;
import com.shadowtools.exception.BusinessException;
import com.shadowtools.features.catalog.scanner.component.ScanLimiter;
import com.shadowtools.shared.ratelimit.RateLimitFilter;
import org.junit.jupiter.api.Test;
import org.springframework.boot.context.properties.bind.Binder;
import org.springframework.boot.env.YamlPropertySourceLoader;
import org.springframework.boot.context.properties.source.ConfigurationPropertySources;
import org.springframework.core.env.MapPropertySource;
import org.springframework.core.env.StandardEnvironment;
import org.springframework.core.io.ClassPathResource;
import org.springframework.data.redis.core.StringRedisTemplate;
import org.springframework.data.redis.core.script.RedisScript;
import org.springframework.mock.web.MockFilterChain;
import org.springframework.mock.web.MockHttpServletRequest;
import org.springframework.mock.web.MockHttpServletResponse;

import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.concurrent.atomic.AtomicLong;

class ScannerRateLimitTest {

    @Test
    void perIpBudgetIsEnforcedAndResetsAfterTheWindow() {
        AtomicLong now = new AtomicLong(1_000_000);
        ScanLimiter limiter = new ScanLimiter(3, 100, now::get);
        for (int i = 0; i < 3; i++) limiter.check("203.0.113.5");
        assertThatThrownBy(() -> limiter.check("203.0.113.5")).isInstanceOfSatisfying(BusinessException.class, e -> {
            assertThat(e.getStatus().value()).isEqualTo(429);
            assertThat(e.getErrorCode()).isEqualTo("RATE_LIMITED");
        });
        limiter.check("203.0.113.6"); // another client is unaffected
        now.addAndGet(60_001);
        limiter.check("203.0.113.5");
    }

    @Test
    void globalCapStopsEveryoneWhenReached() {
        AtomicLong now = new AtomicLong(1_000_000);
        ScanLimiter limiter = new ScanLimiter(100, 5, now::get);
        for (int i = 0; i < 5; i++) limiter.check("198.51.100." + i);
        assertThatThrownBy(() -> limiter.check("198.51.100.99")).isInstanceOf(BusinessException.class);
        now.addAndGet(60_001);
        limiter.check("198.51.100.99");
    }

    @Test
    @SuppressWarnings("unchecked")
    void redisRateLimitFilterAppliesTheStrictScannerRules() throws Exception {
        var env = new StandardEnvironment();
        var loader = new YamlPropertySourceLoader();
        for (var source : loader.load("limits", new ClassPathResource("api-rate-limits.yml"))) {
            env.getPropertySources().addLast(source);
        }
        env.getPropertySources().addLast(new MapPropertySource("x", Map.of()));
        RateLimitProperties props = new Binder(ConfigurationPropertySources.get(env))
                .bind("app.rate-limits", RateLimitProperties.class).get();

        RateLimitProperties.Rule http = props.getRoutes().get("POST /api/v1/public/scan/http");
        RateLimitProperties.Rule tls = props.getRoutes().get("POST /api/v1/public/scan/tls");
        RateLimitProperties.Rule dns = props.getRoutes().get("POST /api/v1/public/scan/dns");
        assertThat(List.of(http, tls, dns)).doesNotContainNull();
        assertThat(http.getRequests()).isLessThan(props.getFallback().getRequests());
        assertThat(tls.getRequests()).isEqualTo(10);

        Map<String, Long> counters = new HashMap<>();
        StringRedisTemplate redis = mock(StringRedisTemplate.class);
        when(redis.execute(any(RedisScript.class), anyList(), any(Object[].class))).thenAnswer(inv -> {
            String key = (String) ((List<?>) inv.getArgument(1)).get(0);
            return counters.merge(key, 1L, Long::sum);
        });
        RateLimitFilter filter = new RateLimitFilter(props, new ObjectMapper().findAndRegisterModules(), redis);

        int allowed = 0;
        MockHttpServletResponse last = null;
        for (int i = 0; i < 12; i++) {
            MockHttpServletRequest request = new MockHttpServletRequest("POST", "/api/v1/public/scan/tls");
            request.setRemoteAddr("203.0.113.9");
            MockHttpServletResponse response = new MockHttpServletResponse();
            MockFilterChain chain = new MockFilterChain();
            filter.doFilter(request, response, chain);
            if (chain.getRequest() != null) allowed++;
            last = response;
        }
        assertThat(allowed).isEqualTo(10);
        assertThat(last.getStatus()).isEqualTo(429);
        assertThat(last.getContentAsString()).contains("RATE_LIMITED");
    }
}
