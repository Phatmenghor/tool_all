package com.shadowtools.shared.ratelimit;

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
import java.util.ArrayList;
import java.util.Comparator;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.atomic.AtomicBoolean;

/** Counts requests per route template and client IP. */
@Component
@Order(2)
@Slf4j
@ConditionalOnProperty(name = "app.rate-limits.enabled", havingValue = "true", matchIfMissing = true)
public class RateLimitFilter extends OncePerRequestFilter {
    private static final PathPattern LOGIN_PATH =
            PathPatternParser.defaultInstance.parse("/api/v1/auth/login");
    static final int MAX_LOCAL_LOGIN_CLIENTS = 10_000;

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
    private final Map<String, LoginWindow> localLoginWindows = new HashMap<>();
    private final AtomicBoolean localLoginLimitActive = new AtomicBoolean();
    private long lastLocalCleanup = System.nanoTime();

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

        String client = ClientIpUtils.getClientIp(request);
        boolean login = method.equals("POST") && LOGIN_PATH.matches(path);
        if (allowRequest(routeKey + ":client:" + client, rule, login, client)) {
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
    private boolean allowRequest(String key, Rule rule, boolean login, String client) {
        try {
            Long count =
                    redis.execute(
                            COUNT,
                            List.of("shadowtools:rl:" + key),
                            Integer.toString(rule.getSeconds()));
            if (count != null) {
                if (login && localLoginLimitActive.compareAndSet(true, false)) {
                    log.info("Redis login rate limiting restored");
                }
                return count <= rule.getRequests();
            }
        } catch (DataAccessException unavailable) {
            log.debug("Redis rate limiter unavailable");
        }
        if (!login) {
            return true;
        }
        if (localLoginLimitActive.compareAndSet(false, true)) {
            log.warn("Redis login rate limiter unavailable, using per-instance login limits");
        }
        return allowLocalLogin(client, rule);
    }

    private synchronized boolean allowLocalLogin(String client, Rule rule) {
        long now = System.nanoTime();
        if (now - lastLocalCleanup >= TimeUnit.SECONDS.toNanos(1)) {
            localLoginWindows.values().removeIf(window -> now - window.expiresAt >= 0);
            lastLocalCleanup = now;
        }
        LoginWindow window = localLoginWindows.get(client);
        if (window == null || now - window.expiresAt >= 0) {
            if (window == null && localLoginWindows.size() >= MAX_LOCAL_LOGIN_CLIENTS) {
                return false;
            }
            window = new LoginWindow(now + TimeUnit.SECONDS.toNanos(rule.getSeconds()));
            localLoginWindows.put(client, window);
        }
        if (window.requests >= rule.getRequests()) return false;
        window.requests++;
        return true;
    }

    private static final class LoginWindow {
        private final long expiresAt;
        private int requests;

        private LoginWindow(long expiresAt) {
            this.expiresAt = expiresAt;
        }
    }

    @Value
    private static class Route {
        String method;
        PathPattern path;
        Rule rule;
    }
}
