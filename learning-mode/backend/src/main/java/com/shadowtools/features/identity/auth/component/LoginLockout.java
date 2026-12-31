package com.shadowtools.features.identity.auth.component;

import com.shadowtools.shared.constants.RedisKeys;

import com.shadowtools.exception.BusinessException;
import com.shadowtools.shared.ratelimit.LocalWindowCounter;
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

    private static final String FAILS = RedisKeys.LOGIN_FAILS;
    private static final String LOCK = RedisKeys.LOGIN_LOCK;

    private final StringRedisTemplate redis;
    /** Used while Redis is unreachable. */
    private final LocalWindowCounter local = new LocalWindowCounter(10_000);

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
                throw locked(left == null || left < 1 ? windowMinutes * 60 : left);
            }
        } catch (BusinessException locked) {
            throw locked;
        } catch (RuntimeException unavailable) {
            log.debug("Redis unavailable, using this instance's sign-in lockout");
            long left = local.remainingSeconds(LOCK + normalize(email));
            if (left > 0) throw locked(left);
        }
    }

    private static BusinessException locked(long seconds) {
        return BusinessException.tooManyRequests(
                "Too many wrong passwords. Try again in " + Math.max(1, (seconds + 59) / 60) + " minutes.",
                "LOGIN_LOCKED",
                Map.of("retryAfterSeconds", seconds));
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
            log.debug("Redis unavailable, sign-in failure counted in this instance");
            recordLocalFailure(normalize(email));
        }
    }

    private void recordLocalFailure(String id) {
        Duration window = Duration.ofMinutes(windowMinutes);
        long count = local.increment(FAILS + id, window);
        // A full table tracks no new address: the per-client sign-in limit still applies.
        if (count != LocalWindowCounter.FULL && count >= maxFailures) {
            local.increment(LOCK + id, window);
            local.remove(FAILS + id);
        }
    }

    /** Forgets the count after a successful sign-in. */
    public void clear(String email) {
        local.remove(FAILS + normalize(email));
        try {
            redis.delete(FAILS + normalize(email));
        } catch (RuntimeException unavailable) {
            log.debug("Redis unavailable, email-based sign-in count kept");
        }
    }

    private static String normalize(String email) {
        return email == null ? "" : email.trim().toLowerCase(Locale.ROOT);
    }
}
