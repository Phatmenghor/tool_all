package com.shadowtools.features.engagement.usage.component;

import com.shadowtools.shared.constants.RedisKeys;

import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.data.redis.core.StringRedisTemplate;
import org.springframework.stereotype.Component;

import java.time.Duration;

/**
 * Cheap Redis checks that keep the log honest: one record per opening id, no double click, and a
 * ceiling per visitor. Every check lets the opening through when Redis is down; the unique open id
 * in the database is the last line of defence.
 */
@Slf4j
@Component
@RequiredArgsConstructor
public class UsageGuard {

    /** How long an opening id is remembered (covers every client retry). */
    static final Duration OPEN_ID_TTL = Duration.ofHours(24);

    /** The same visitor opening the same tool again inside this window counts once. */
    static final Duration REPEAT_WINDOW = Duration.ofMinutes(30);

    /** Openings one visitor can log per minute; more is a script, not a person. */
    public static final int MAX_PER_MINUTE = 60;

    private static final Duration BUDGET_WINDOW = Duration.ofMinutes(1);

    private final StringRedisTemplate redis;

    /** True the first time this opening id is seen. */
    public boolean firstSightingOfOpenId(String openId) {
        return claim(RedisKeys.USAGE_OPEN + openId, OPEN_ID_TTL);
    }

    /** True unless the same visitor just opened the same tool. */
    public boolean notRepeat(String actor, String toolSlug) {
        return claim(RedisKeys.USAGE_REPEAT + actor + ":" + toolSlug, REPEAT_WINDOW);
    }

    /** True while the visitor is still under the per-minute ceiling. */
    public boolean withinBudget(String actor) {
        try {
            String key = RedisKeys.USAGE_BUDGET + actor;
            Long count = redis.opsForValue().increment(key);
            if (count != null && count == 1L) redis.expire(key, BUDGET_WINDOW);
            return count == null || count <= MAX_PER_MINUTE;
        } catch (Exception e) {
            log.debug("usage budget check skipped: {}", e.toString());
            return true;
        }
    }

    /** Lets a retry with the same opening id try again after a failed write. */
    public void release(String openId) {
        try {
            redis.delete(RedisKeys.USAGE_OPEN + openId);
        } catch (Exception e) {
            log.debug("usage release skipped: {}", e.toString());
        }
    }

    private boolean claim(String key, Duration ttl) {
        try {
            Boolean first = redis.opsForValue().setIfAbsent(key, "1", ttl);
            return first == null || first;
        } catch (Exception e) {
            log.debug("usage claim skipped: {}", e.toString());
            return true;
        }
    }
}
