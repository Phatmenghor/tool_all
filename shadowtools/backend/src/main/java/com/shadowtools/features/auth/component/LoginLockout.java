package com.shadowtools.features.auth.component;

import com.shadowtools.exception.BusinessException;
import java.time.Duration;
import java.util.Locale;
import java.util.Map;
import java.util.concurrent.TimeUnit;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.data.redis.core.StringRedisTemplate;
import org.springframework.stereotype.Component;

/**
 * Locks password sign-in for an email after repeated wrong passwords. Counted per email (existing
 * or not, so it reveals nothing) in Redis, so every backend instance shares the count.
 */
@Component
@RequiredArgsConstructor
@Slf4j
public class LoginLockout {

    private static final String FAILS = "shadowtools:login:fails:";
    private static final String LOCK = "shadowtools:login:lock:";

    private final StringRedisTemplate redis;

    @Value("${app.login-lockout.max-failures:5}")
    private int maxFailures;

    @Value("${app.login-lockout.window-minutes:15}")
    private long windowMinutes;

    /** Rejects the attempt while the email is locked. */
    public void assertOpen(String email) {
        try {
            String key = LOCK + normalize(email);
            if (Boolean.TRUE.equals(redis.hasKey(key))) {
                Long left = redis.getExpire(key, TimeUnit.SECONDS);
                long seconds = left == null || left < 1 ? windowMinutes * 60 : left;
                throw BusinessException.tooManyRequests(
                        "Too many wrong passwords. Try again in " + Math.max(1, (seconds + 59) / 60) + " minutes.",
                        "LOGIN_LOCKED",
                        Map.of("retryAfterSeconds", seconds));
            }
        } catch (BusinessException locked) {
            throw locked;
        } catch (RuntimeException unavailable) {
            log.warn("Redis unavailable, sign-in lockout skipped: {}", unavailable.getMessage());
        }
    }

    /** Counts one wrong password and locks the email once the limit is reached. */
    public void recordFailure(String email) {
        try {
            String id = normalize(email);
            Long count = redis.opsForValue().increment(FAILS + id);
            if (count != null && count == 1) redis.expire(FAILS + id, Duration.ofMinutes(windowMinutes));
            if (count != null && count >= maxFailures) {
                redis.opsForValue().set(LOCK + id, "1", Duration.ofMinutes(windowMinutes));
                redis.delete(FAILS + id);
            }
        } catch (RuntimeException unavailable) {
            log.warn("Redis unavailable, failed sign-in not counted: {}", unavailable.getMessage());
        }
    }

    /** Forgets the count after a successful sign-in. */
    public void clear(String email) {
        try {
            redis.delete(FAILS + normalize(email));
        } catch (RuntimeException unavailable) {
            log.warn("Redis unavailable, failed sign-in count kept: {}", unavailable.getMessage());
        }
    }

    private static String normalize(String email) {
        return email == null ? "" : email.trim().toLowerCase(Locale.ROOT);
    }
}
