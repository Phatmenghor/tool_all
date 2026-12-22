package com.movie.security;

import static org.junit.jupiter.api.Assertions.*;

import com.movie.exception.ApiException;
import com.movie.support.Props;

import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.condition.EnabledIfEnvironmentVariable;
import org.springframework.context.annotation.ClassPathScanningCandidateComponentProvider;
import org.springframework.core.annotation.AnnotatedElementUtils;
import org.springframework.core.type.filter.AnnotationTypeFilter;
import org.springframework.dao.QueryTimeoutException;
import org.springframework.data.redis.connection.RedisPassword;
import org.springframework.data.redis.connection.RedisStandaloneConfiguration;
import org.springframework.data.redis.connection.lettuce.LettuceConnectionFactory;
import org.springframework.data.redis.core.StringRedisTemplate;
import org.springframework.data.redis.core.script.RedisScript;
import org.springframework.http.server.PathContainer;
import org.springframework.mock.web.MockHttpServletRequest;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.util.ArrayList;
import java.util.Arrays;
import java.util.HashSet;
import java.util.List;
import java.util.UUID;

class RedisRequestLimitsTest {
    @Test
    void allControllerMappingsHaveAnExplicitBudget() throws Exception {
        var scanner = new ClassPathScanningCandidateComponentProvider(false);
        scanner.addIncludeFilter(new AnnotationTypeFilter(RestController.class));
        var controllerRoutes = new HashSet<String>();
        for (var bean : scanner.findCandidateComponents("com.movie.features")) {
            Class<?> type = Class.forName(bean.getBeanClassName());
            var base = AnnotatedElementUtils.findMergedAnnotation(type, RequestMapping.class);
            for (var method : type.getDeclaredMethods()) {
                var mapping =
                        AnnotatedElementUtils.findMergedAnnotation(method, RequestMapping.class);
                if (mapping == null) continue;
                String[] suffixes = mapping.path().length == 0 ? new String[] {""} : mapping.path();
                for (var prefix : base.path()) {
                    for (var suffix : suffixes) {
                        Arrays.stream(mapping.method())
                                .forEach(
                                        verb -> controllerRoutes.add(verb + " " + prefix + suffix));
                    }
                }
            }
        }
        var configured = Props.rateLimits().getRoutes().keySet();
        assertFalse(controllerRoutes.isEmpty());
        assertEquals(controllerRoutes, configured);
    }

    @Test
    void routesShareResourceIdsButSeparateClientAndAccountKeys() {
        var keys = new ArrayList<String>();
        var redis =
                new StringRedisTemplate() {
                    @Override
                    public <T> T execute(
                            RedisScript<T> script, List<String> redisKeys, Object... args) {
                        keys.add(redisKeys.getFirst());
                        @SuppressWarnings("unchecked")
                        T allowed = (T) Long.valueOf(0);
                        return allowed;
                    }
                };
        var limits = new RedisRequestLimits(redis, Props.security(), Props.rateLimits());
        var request = new MockHttpServletRequest("GET", "/api/v1/movies/5");
        limits.checkClient(request, PathContainer.parsePath(request.getRequestURI()));
        request.setMethod("HEAD");
        limits.checkClient(request, PathContainer.parsePath("/api/v1/movies/23"));
        request.setMethod("POST");
        limits.checkClient(request, PathContainer.parsePath("/api/v1/movies/home"));
        limits.checkLoginAccount(" Staff@Example.com ");
        limits.checkLoginAccount("staff@example.com");
        assertTrue(keys.getFirst().contains("/movies/{id}"));
        assertEquals(keys.get(0), keys.get(1));
        assertNotEquals(keys.get(0), keys.get(2));
        assertEquals(keys.get(3), keys.get(4));
        assertFalse(keys.get(3).contains("example.com"));
    }

    @Test
    void aRedisFailureClosesTheBudgetInsteadOfUsingAnInMemoryFallback() {
        var redis =
                new StringRedisTemplate() {
                    @Override
                    public <T> T execute(RedisScript<T> script, List<String> keys, Object... args) {
                        throw new QueryTimeoutException("private Redis details");
                    }
                };
        var limits = new RedisRequestLimits(redis, Props.security(), Props.rateLimits());
        var error =
                assertThrows(
                        ApiException.class, () -> limits.checkLoginAccount("staff@example.com"));
        assertEquals(503, error.getStatusCode().value());
        assertEquals("SERVICE_UNAVAILABLE", error.code());
    }

    @Test
    @EnabledIfEnvironmentVariable(named = "MOVIE_TEST_REDIS_PORT", matches = "[0-9]+")
    void realRedisSharesTheBudgetBetweenInstancesAndAttachesExpiry() {
        var configuration =
                new RedisStandaloneConfiguration(
                        "127.0.0.1", Integer.parseInt(System.getenv("MOVIE_TEST_REDIS_PORT")));
        String password = System.getenv("MOVIE_TEST_REDIS_PASSWORD");
        if (password != null) configuration.setPassword(RedisPassword.of(password));

        var factory = new LettuceConnectionFactory(configuration);
        factory.afterPropertiesSet();
        try {
            var redis = new StringRedisTemplate(factory);
            var settings = Props.rateLimits();
            settings.getLoginAccount().setRequests(1);
            var home = settings.getRoutes().get("POST /api/v1/movies/home");
            home.setRequests(1);
            home.setSeconds(5);
            var first = new RedisRequestLimits(redis, Props.security(), settings);
            var second = new RedisRequestLimits(redis, Props.security(), settings);
            String login = UUID.randomUUID() + "@example.com";
            first.checkLoginAccount(login);
            var limit = assertThrows(ApiException.class, () -> second.checkLoginAccount(login));
            assertEquals(429, limit.getStatusCode().value());
            long ttl = Long.parseLong(limit.getHeaders().getFirst("Retry-After"));
            assertTrue(ttl > 0 && ttl <= settings.getLoginAccount().getSeconds());

            var request = new MockHttpServletRequest("POST", "/api/v1/movies/home");
            request.setRemoteAddr(UUID.randomUUID().toString());
            var path = PathContainer.parsePath(request.getRequestURI());
            first.checkClient(request, path);
            var endpointLimit =
                    assertThrows(ApiException.class, () -> second.checkClient(request, path));
            assertEquals(429, endpointLimit.getStatusCode().value());
            long endpointTtl = Long.parseLong(endpointLimit.getHeaders().getFirst("Retry-After"));
            assertTrue(endpointTtl > 0 && endpointTtl <= home.getSeconds());
            second.checkClient(request, PathContainer.parsePath("/api/v1/movies/all"));
        } finally {
            factory.destroy();
        }
    }
}
