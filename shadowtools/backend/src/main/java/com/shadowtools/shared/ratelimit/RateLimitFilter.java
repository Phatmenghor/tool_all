package com.shadowtools.shared.ratelimit;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.github.benmanes.caffeine.cache.Cache;
import com.github.benmanes.caffeine.cache.Caffeine;
import com.shadowtools.config.AppProperties;
import com.shadowtools.shared.dto.ApiResponse;
import com.shadowtools.shared.utils.ClientIpUtils;
import io.github.bucket4j.Bandwidth;
import io.github.bucket4j.Bucket;
import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.core.annotation.Order;
import org.springframework.data.redis.core.StringRedisTemplate;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.stereotype.Component;
import org.springframework.web.filter.OncePerRequestFilter;

import java.io.IOException;
import java.time.Duration;
import java.time.Instant;
import java.util.Optional;
import java.util.concurrent.TimeUnit;

/**
 * Per-IP rate limiter backed by Redis fixed-minute counters when available, with automatic Bucket4j
 * + Caffeine fallback if Redis is disabled or unreachable.
 */
@Component
@Order(2)
@Slf4j
@ConditionalOnProperty(name = "app.rate-limit.enabled", havingValue = "true", matchIfMissing = true)
public class RateLimitFilter extends OncePerRequestFilter {

    private static final Duration WINDOW = Duration.ofMinutes(1);

    private final AppProperties props;
    private final ObjectMapper objectMapper;
    private final Optional<StringRedisTemplate> redisTemplate;

    private final Cache<String, Bucket> generalBuckets =
            Caffeine.newBuilder()
                    .expireAfterAccess(Duration.ofMinutes(2))
                    .maximumSize(50_000)
                    .build();
    private final Cache<String, Bucket> authBuckets =
            Caffeine.newBuilder()
                    .expireAfterAccess(Duration.ofMinutes(2))
                    .maximumSize(10_000)
                    .build();

    public RateLimitFilter(
            AppProperties props,
            ObjectMapper objectMapper,
            @Autowired(required = false) StringRedisTemplate redisTemplate) {
        this.props = props;
        this.objectMapper = objectMapper;
        this.redisTemplate = Optional.ofNullable(redisTemplate);
    }

    @Override
    protected boolean shouldNotFilter(HttpServletRequest request) {
        return request.getRequestURI().startsWith("/actuator");
    }

    @Override
    protected void doFilterInternal(
            HttpServletRequest request, HttpServletResponse response, FilterChain chain)
            throws IOException, ServletException {
        String ip = ClientIpUtils.getClientIp(request);
        boolean authPath =
                request.getRequestURI().startsWith("/api/v1/auth/login")
                        || request.getRequestURI().startsWith("/api/v1/auth/register")
                        || request.getRequestURI().startsWith("/api/v1/auth/google")
                        || request.getRequestURI().startsWith("/api/v1/auth/otp");
        int limit =
                authPath
                        ? props.getRateLimit().getAuthRequestsPerMinute()
                        : props.getRateLimit().getRequestsPerMinute();

        if (allowRequest(ip, authPath, limit)) {
            chain.doFilter(request, response);
            return;
        }

        log.warn("Rate limit exceeded ip={} path={}", ip, request.getRequestURI());
        response.setStatus(HttpStatus.TOO_MANY_REQUESTS.value());
        response.setContentType(MediaType.APPLICATION_JSON_VALUE);
        objectMapper.writeValue(
                response.getOutputStream(),
                ApiResponse.failure(
                        "Too many requests. Please slow down and try again.",
                        java.util.Map.of("errorCode", "RATE_LIMITED")));
    }

    private boolean allowRequest(String ip, boolean authPath, int limit) {
        if (redisTemplate.isPresent()) {
            try {
                long minuteBucket = Instant.now().getEpochSecond() / 60;
                String key =
                        "shadowtools:rl:" + (authPath ? "auth:" : "api:") + ip + ":" + minuteBucket;
                Long count = redisTemplate.get().opsForValue().increment(key);
                if (count != null && count == 1L) {
                    redisTemplate.get().expire(key, 65, TimeUnit.SECONDS);
                }
                if (count != null) {
                    return count <= limit;
                }
            } catch (Exception ex) {
                log.warn(
                        "Redis rate limit failed, falling back to local Bucket4j: {}",
                        ex.getMessage());
            }
        }
        Bucket bucket =
                authPath
                        ? authBuckets.get(ip, k -> build(limit))
                        : generalBuckets.get(ip, k -> build(limit));
        return bucket.tryConsume(1);
    }

    private Bucket build(int perMinute) {
        return Bucket.builder()
                .addLimit(
                        Bandwidth.builder()
                                .capacity(perMinute)
                                .refillGreedy(perMinute, WINDOW)
                                .build())
                .build();
    }
}
