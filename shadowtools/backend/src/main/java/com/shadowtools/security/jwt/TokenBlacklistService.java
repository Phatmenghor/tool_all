package com.shadowtools.security.jwt;

import com.github.benmanes.caffeine.cache.Cache;
import com.github.benmanes.caffeine.cache.Caffeine;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.data.redis.core.StringRedisTemplate;
import org.springframework.stereotype.Service;

import java.util.Optional;
import java.util.concurrent.TimeUnit;

/**
 * Token revocation list backed by Redis when available (for multi-node consistency), with an
 * automatic in-memory Caffeine fallback if Redis is disabled or unreachable.
 */
@Service
@Slf4j
public class TokenBlacklistService {

    private static final String PREFIX = "shadowtools:jwt:blacklist:";

    private final Optional<StringRedisTemplate> redisTemplate;
    private final Cache<String, Long> localFallback =
            Caffeine.newBuilder().maximumSize(100_000).expireAfterWrite(7, TimeUnit.DAYS).build();

    public TokenBlacklistService(@Autowired(required = false) StringRedisTemplate redisTemplate) {
        this.redisTemplate = Optional.ofNullable(redisTemplate);
    }

    /** Rejects a revoked token for the remainder of its lifetime. */
    public void blacklist(String token, long ttlMillis) {
        long ttl = Math.max(ttlMillis, 1000L);
        localFallback.put(token, System.currentTimeMillis() + ttl);
        redisTemplate.ifPresent(
                redis -> {
                    try {
                        redis.opsForValue().set(PREFIX + token, "1", ttl, TimeUnit.MILLISECONDS);
                    } catch (Exception ex) {
                        log.warn(
                                "Redis blacklist write failed, using local fallback: {}",
                                ex.getMessage());
                    }
                });
    }

    /** Checks whether a token was revoked before expiration. */
    public boolean isBlacklisted(String token) {
        if (redisTemplate.isPresent()) {
            try {
                Boolean exists = redisTemplate.get().hasKey(PREFIX + token);
                if (Boolean.TRUE.equals(exists)) {
                    return true;
                }
            } catch (Exception ex) {
                log.warn(
                        "Redis blacklist read failed, checking local fallback: {}",
                        ex.getMessage());
            }
        }
        Long expiresAt = localFallback.getIfPresent(token);
        if (expiresAt == null) return false;
        if (expiresAt < System.currentTimeMillis()) {
            localFallback.invalidate(token);
            return false;
        }
        return true;
    }
}
