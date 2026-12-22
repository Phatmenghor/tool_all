package com.shadowtools.security.jwt;

import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.data.redis.core.StringRedisTemplate;
import org.springframework.stereotype.Service;

import java.util.concurrent.TimeUnit;

/** Revoked-token list kept in Redis, so every backend instance rejects a signed-out token. */
@Service
@RequiredArgsConstructor
@Slf4j
public class TokenBlacklistService {

    private static final String PREFIX = "shadowtools:jwt:blacklist:";

    private final StringRedisTemplate redis;

    /** Rejects a revoked token for the remainder of its lifetime. */
    public void blacklist(String token, long ttlMillis) {
        try {
            redis.opsForValue()
                    .set(PREFIX + token, "1", Math.max(ttlMillis, 1000L), TimeUnit.MILLISECONDS);
        } catch (RuntimeException ex) {
            log.warn("Redis blacklist write failed: {}", ex.getMessage());
        }
    }

    /** Checks whether a token was revoked before it expired. */
    public boolean isBlacklisted(String token) {
        try {
            return Boolean.TRUE.equals(redis.hasKey(PREFIX + token));
        } catch (RuntimeException ex) {
            log.warn("Redis blacklist read failed: {}", ex.getMessage());
            return false;
        }
    }
}
