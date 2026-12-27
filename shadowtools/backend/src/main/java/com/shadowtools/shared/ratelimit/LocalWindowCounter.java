package com.shadowtools.shared.ratelimit;

import java.time.Duration;
import java.util.HashMap;
import java.util.Map;
import java.util.concurrent.TimeUnit;

/**
 * Bounded fixed-window counters kept in this instance, used while Redis is unreachable so that limits
 * keep applying (per instance instead of shared). A full counter never evicts a live window: a new key
 * is refused instead.
 */
public final class LocalWindowCounter {
    /** Returned by {@link #increment} when a new key does not fit: treat it as over every limit. */
    public static final long FULL = Long.MAX_VALUE;

    private final int maxKeys;
    private final Map<String, Window> windows = new HashMap<>();
    private long lastCleanup = System.nanoTime();

    public LocalWindowCounter(int maxKeys) {
        this.maxKeys = maxKeys;
    }

    /** Counts one event and returns the total in the key's current window, or {@link #FULL}. */
    public synchronized long increment(String key, Duration length) {
        long now = System.nanoTime();
        cleanUp(now);
        Window window = windows.get(key);
        if (window == null || now - window.expiresAt >= 0) {
            if (window == null && windows.size() >= maxKeys) {
                return FULL;
            }
            window = new Window(now + length.toNanos());
            windows.put(key, window);
        }
        return ++window.count;
    }

    /** The count in the key's current window. An unknown key in a full counter reads {@link #FULL}. */
    public synchronized long count(String key) {
        long now = System.nanoTime();
        cleanUp(now);
        Window window = windows.get(key);
        if (window == null) return windows.size() >= maxKeys ? FULL : 0;
        return now - window.expiresAt >= 0 ? 0 : window.count;
    }

    /** Seconds until the key's window ends (rounded up), 0 when there is none. */
    public synchronized long remainingSeconds(String key) {
        Window window = windows.get(key);
        long left = window == null ? 0 : window.expiresAt - System.nanoTime();
        return left <= 0 ? 0 : TimeUnit.NANOSECONDS.toSeconds(left - 1) + 1;
    }

    public synchronized void remove(String key) {
        windows.remove(key);
    }

    private void cleanUp(long now) {
        if (now - lastCleanup >= TimeUnit.SECONDS.toNanos(1)) {
            windows.values().removeIf(window -> now - window.expiresAt >= 0);
            lastCleanup = now;
        }
    }

    private static final class Window {
        private final long expiresAt;
        private long count;

        private Window(long expiresAt) {
            this.expiresAt = expiresAt;
        }
    }
}
