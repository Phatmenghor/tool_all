package com.movie.security;

import com.movie.config.RateLimitProperties;
import com.movie.config.SecurityProperties;
import com.movie.exception.ApiException;
import com.movie.shared.constant.ApiPaths;
import com.movie.shared.constant.CacheKeys;
import com.movie.shared.constant.HeaderNames;

import jakarta.servlet.http.HttpServletRequest;

import org.springframework.dao.DataAccessException;
import org.springframework.data.redis.core.StringRedisTemplate;
import org.springframework.data.redis.core.script.DefaultRedisScript;
import org.springframework.http.server.PathContainer;
import org.springframework.stereotype.Component;
import org.springframework.web.bind.annotation.RequestMethod;
import org.springframework.web.util.pattern.PathPattern;
import org.springframework.web.util.pattern.PathPatternParser;

import java.net.InetAddress;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.List;
import java.util.Locale;
import java.util.UUID;

/** Applies fixed-window client and account budgets using Redis as the sole counter store. */
@Component
public class RedisRequestLimits {
    private static final DefaultRedisScript<Long> COUNT =
            new DefaultRedisScript<>(
                    """
                    local count = tonumber(redis.call('GET', KEYS[1])) or 0
                    local ttl = redis.call('PTTL', KEYS[1])
                    if ttl < 0 then
                        redis.call('SET', KEYS[1], 1, 'EX', ARGV[1])
                    elseif count >= tonumber(ARGV[2]) then
                        return math.max(1, math.ceil(ttl / 1000))
                    else
                        redis.call('INCR', KEYS[1])
                    end
                    return 0
                    """,
                    Long.class);

    private final StringRedisTemplate redis;
    private final SecurityProperties security;
    private final RateLimitProperties properties;
    private final List<Route> routes;

    public RedisRequestLimits(
            StringRedisTemplate redis,
            SecurityProperties security,
            RateLimitProperties properties) {
        this.redis = redis;
        this.security = security;
        this.properties = properties;

        // Reject invalid rules at startup and prioritize literal paths over variables.
        var configured = new ArrayList<Route>();
        properties
                .getRoutes()
                .forEach(
                        (entry, budget) -> {
                            String[] parts = entry.split(" ", 2);
                            if (parts.length != 2 || !parts[1].startsWith(ApiPaths.API_PREFIX)) {
                                throw new IllegalArgumentException(
                                        "Invalid rate-limit route " + entry);
                            }
                            String method = RequestMethod.valueOf(parts[0]).name();
                            if (method.equals("HEAD")) {
                                throw new IllegalArgumentException(
                                        "Configure the GET budget for " + entry);
                            }
                            configured.add(
                                    new Route(
                                            method,
                                            PathPatternParser.defaultInstance.parse(parts[1]),
                                            budget));
                        });
        configured.sort(Comparator.comparing(Route::getPath, PathPattern.SPECIFICITY_COMPARATOR));
        this.routes = List.copyOf(configured);
    }

    public void checkClient(HttpServletRequest request, PathContainer path) {
        // A variable route shares one budget across all concrete resource identifiers.
        String method = request.getMethod().equals("HEAD") ? "GET" : request.getMethod();
        var route =
                routes.stream()
                        .filter(
                                rule ->
                                        rule.getMethod().equals(method)
                                                && rule.getPath().matches(path))
                        .findFirst();
        String key =
                route.map(rule -> method + ":" + rule.getPath().getPatternString())
                        .orElse("default");
        check(
                key + ":client:" + clientAddress(request),
                route.map(Route::getBudget).orElse(properties.getFallback()));
    }

    public void checkLoginAccount(String email) {
        if (email == null || email.isBlank()) return;
        // Redis keys contain a stable identifier instead of the original email address.
        var identifier =
                UUID.nameUUIDFromBytes(
                        email.strip().toLowerCase(Locale.ROOT).getBytes(StandardCharsets.UTF_8));
        check("login:account:" + identifier, properties.getLoginAccount());
    }

    private void check(String key, RateLimitProperties.Budget budget) {
        Long retry;
        try {
            retry =
                    redis.execute(
                            COUNT,
                            List.of(CacheKeys.REQUEST_LIMIT + key),
                            Integer.toString(budget.getSeconds()),
                            Integer.toString(budget.getRequests()));
        } catch (DataAccessException unavailable) {
            throw ApiException.unavailable(unavailable);
        }
        if (retry == null) throw ApiException.unavailable(null);
        if (retry > 0) throw ApiException.rateLimited(retry);
    }

    private String clientAddress(HttpServletRequest request) {
        // Only configured ingress peers may supply X-Real-IP and must overwrite it.
        String peer = request.getRemoteAddr();
        if (security.getTrustedProxies() != null && security.getTrustedProxies().contains(peer)) {
            String address = request.getHeader(HeaderNames.REAL_IP);
            if (address != null) {
                try {
                    return InetAddress.ofLiteral(address).getHostAddress();
                } catch (IllegalArgumentException invalid) {
                    return peer;
                }
            }
        }
        return peer;
    }

    @lombok.Value
    private static class Route {
        String method;
        PathPattern path;
        RateLimitProperties.Budget budget;
    }
}
