package com.shadowtools.shared.ratelimit;

import com.shadowtools.shared.constants.ApiPaths;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.shadowtools.config.RateLimitProperties;
import com.shadowtools.config.RateLimitProperties.Rule;
import com.shadowtools.shared.dto.ApiResponse;
import com.shadowtools.shared.utils.ClientIpUtils;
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
import java.util.concurrent.atomic.AtomicBoolean;

/**
 * Counts requests per route template and client IP: in Redis, shared by all instances, and in this
 * instance's memory while Redis is unreachable.
 */
@Component
@Order(2)
@Slf4j
@ConditionalOnProperty(name = "app.rate-limits.enabled", havingValue = "true", matchIfMissing = true)
public class RateLimitFilter extends OncePerRequestFilter {
    private static final PathPattern LOGIN_PATH =
            PathPatternParser.defaultInstance.parse(ApiPaths.AUTH_LOGIN);
    static final int MAX_LOCAL_LOGIN_CLIENTS = 10_000;
    static final int MAX_LOCAL_REQUEST_KEYS = 50_000;

    private static final DefaultRedisScript<Long> COUNT = new DefaultRedisScript<>(
            """
            local count = redis.call('INCR', KEYS[1])
            if count == 1 then redis.call('EXPIRE', KEYS[1], ARGV[1]) end
            return count
            """, Long.class);

    private final RateLimitProperties properties;
    private final ObjectMapper objectMapper;
    private final StringRedisTemplate redis;
    private final List<Route> routes;
    private final LocalWindowCounter localLogins = new LocalWindowCounter(MAX_LOCAL_LOGIN_CLIENTS);
    private final LocalWindowCounter localRequests = new LocalWindowCounter(MAX_LOCAL_REQUEST_KEYS);
    private final AtomicBoolean localLimitActive = new AtomicBoolean();

    public RateLimitFilter(
            RateLimitProperties properties,
            ObjectMapper objectMapper,
            StringRedisTemplate redis) {
        this.properties = properties;
        this.objectMapper = objectMapper;
        this.redis = redis;
        List<Route> configured = new ArrayList<>();
        properties.getRoutes().forEach((entry, rule) -> {
            String[] parts = entry.split(" ", 2);
            if (parts.length != 2 || !parts[1].startsWith(ApiPaths.API_PREFIX)) {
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
    }

    @Override
    protected boolean shouldNotFilter(HttpServletRequest request) {
        String uri = request.getRequestURI().substring(request.getContextPath().length());
        return request.getMethod().equals("OPTIONS")
                || uri.equals(ApiPaths.ACTUATOR)
                || uri.startsWith(ApiPaths.ACTUATOR + "/");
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

        String client = ClientIpUtils.getClientIp(request);
        boolean login = method.equals("POST") && LOGIN_PATH.matches(path);
        if (allowRequest(routeKey + ":client:" + client, rule, login)) {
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

    /** Counts the request in Redis so every backend instance shares one limit. */
    private boolean allowRequest(String key, Rule rule, boolean login) {
        try {
            Long count =
                    redis.execute(
                            COUNT,
                            List.of("shadowtools:rl:" + key),
                            Integer.toString(rule.getSeconds()));
            if (count != null) {
                if (localLimitActive.compareAndSet(true, false)) {
                    log.info("Redis rate limiting restored");
                }
                return count <= rule.getRequests();
            }
        } catch (DataAccessException unavailable) {
            log.debug("Redis rate limiter unavailable");
        }
        if (localLimitActive.compareAndSet(false, true)) {
            log.warn("Redis rate limiter unavailable, using per-instance limits");
        }
        // Sign-in has its own table, so a flood on other routes cannot take its slots.
        LocalWindowCounter local = login ? localLogins : localRequests;
        return local.increment(key, Duration.ofSeconds(rule.getSeconds())) <= rule.getRequests();
    }

    @Value
    private static class Route {
        String method;
        PathPattern path;
        Rule rule;
    }
}
