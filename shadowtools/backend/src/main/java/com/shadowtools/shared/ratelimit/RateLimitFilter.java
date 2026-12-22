package com.shadowtools.shared.ratelimit;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.github.benmanes.caffeine.cache.Cache;
import com.github.benmanes.caffeine.cache.Caffeine;
import com.shadowtools.config.RateLimitProperties;
import com.shadowtools.config.RateLimitProperties.Rule;
import com.shadowtools.shared.dto.ApiResponse;
import com.shadowtools.shared.utils.ClientIpUtils;
import io.github.bucket4j.Bandwidth;
import io.github.bucket4j.Bucket;
import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import lombok.Value;
import lombok.extern.slf4j.Slf4j;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.core.annotation.Order;
import org.springframework.dao.DataAccessException;
import org.springframework.data.redis.core.StringRedisTemplate;
import org.springframework.data.redis.core.script.DefaultRedisScript;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.server.PathContainer;
import org.springframework.http.server.RequestPath;
import org.springframework.stereotype.Component;
import org.springframework.web.bind.annotation.RequestMethod;
import org.springframework.web.filter.OncePerRequestFilter;
import org.springframework.web.util.pattern.PathPattern;
import org.springframework.web.util.pattern.PathPatternParser;

import java.io.IOException;
import java.time.Duration;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.List;
import java.util.Map;
import java.util.Optional;

/** Counts requests per route template and client IP. */
@Component
@Order(2)
@Slf4j
@ConditionalOnProperty(name = "app.rate-limits.enabled", havingValue = "true", matchIfMissing = true)
public class RateLimitFilter extends OncePerRequestFilter {
    private static final DefaultRedisScript<Long> COUNT = new DefaultRedisScript<>(
            """
            local count = redis.call('INCR', KEYS[1])
            if count == 1 then redis.call('EXPIRE', KEYS[1], ARGV[1]) end
            return count
            """, Long.class);

    private final RateLimitProperties properties;
    private final ObjectMapper objectMapper;
    private final Optional<StringRedisTemplate> redisTemplate;
    private final List<Route> routes;
    private final Cache<String, Bucket> buckets;

    public RateLimitFilter(
            RateLimitProperties properties,
            ObjectMapper objectMapper,
            Optional<StringRedisTemplate> redisTemplate) {
        this.properties = properties;
        this.objectMapper = objectMapper;
        this.redisTemplate = redisTemplate;
        List<Route> configured = new ArrayList<>();
        properties.getRoutes().forEach((entry, rule) -> {
            String[] parts = entry.split(" ", 2);
            if (parts.length != 2 || !parts[1].startsWith("/api/")) {
                throw new IllegalArgumentException("Invalid rate-limit route " + entry);
            }
            String method = RequestMethod.valueOf(parts[0]).name();
            if (method.equals("HEAD") || method.equals("OPTIONS")) {
                throw new IllegalArgumentException("Unsupported rate-limit route " + entry);
            }
            configured.add(new Route(method, PathPatternParser.defaultInstance.parse(parts[1]), rule));
        });
        configured.sort(Comparator.comparing(Route::getPath, PathPattern.SPECIFICITY_COMPARATOR));
        routes = List.copyOf(configured);
        int longestWindow = routes.stream().mapToInt(route -> route.getRule().getSeconds())
                .max().orElse(0);
        int expirySeconds = Math.max(longestWindow, properties.getFallback().getSeconds());
        buckets = Caffeine.newBuilder()
                .expireAfterAccess(Duration.ofSeconds(expirySeconds))
                .maximumSize(50_000)
                .build();
    }

    @Override
    protected boolean shouldNotFilter(HttpServletRequest request) {
        String uri = request.getRequestURI().substring(request.getContextPath().length());
        return request.getMethod().equals("OPTIONS")
                || uri.equals("/actuator")
                || uri.startsWith("/actuator/");
    }

    @Override
    protected void doFilterInternal(
            HttpServletRequest request, HttpServletResponse response, FilterChain chain)
            throws IOException, ServletException {
        PathContainer path = RequestPath.parse(request.getRequestURI(), request.getContextPath())
                .pathWithinApplication();
        String method = request.getMethod().equals("HEAD") ? "GET" : request.getMethod();
        String routeKey = "default";
        Rule rule = properties.getFallback();
        for (Route route : routes) {
            if (route.getMethod().equals(method) && route.getPath().matches(path)) {
                routeKey = method + ":" + route.getPath().getPatternString();
                rule = route.getRule();
                break;
            }
        }

        if (allowRequest(routeKey + ":client:" + ClientIpUtils.getClientIp(request), rule)) {
            chain.doFilter(request, response);
            return;
        }

        response.setStatus(HttpStatus.TOO_MANY_REQUESTS.value());
        response.setContentType(MediaType.APPLICATION_JSON_VALUE);
        objectMapper.writeValue(
                response.getOutputStream(),
                ApiResponse.failure(
                        "Too many requests. Please slow down and try again.",
                        Map.of("errorCode", "RATE_LIMITED")));
    }

    private boolean allowRequest(String key, Rule rule) {
        if (redisTemplate.isPresent()) {
            try {
                Long count = redisTemplate.get().execute(COUNT, List.of("shadowtools:rl:" + key),
                        Integer.toString(rule.getSeconds()));
                if (count != null) return count <= rule.getRequests();
            } catch (DataAccessException unavailable) {
                log.debug("Redis unavailable, using local rate limit");
            }
        }
        Bucket bucket = buckets.get(key, ignored -> Bucket.builder()
                .addLimit(Bandwidth.builder()
                        .capacity(rule.getRequests())
                        .refillIntervally(rule.getRequests(), Duration.ofSeconds(rule.getSeconds()))
                        .build())
                .build());
        return bucket.tryConsume(1);
    }

    @Value
    private static class Route {
        String method;
        PathPattern path;
        Rule rule;
    }
}
