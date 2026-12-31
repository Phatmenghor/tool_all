package com.shadowtools.features.catalog.scanner.component;

import com.shadowtools.exception.BusinessException;
import com.shadowtools.features.catalog.scanner.config.ScannerProperties;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Component;

import java.nio.ByteBuffer;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.security.SecureRandom;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.atomic.AtomicLong;
import java.util.function.LongSupplier;

/**
 * In-process guard in front of the Redis limiter: a per-IP budget across all three scanner
 * endpoints and a global cap. It still works when Redis is down. Keys are salted hashes of the
 * address, kept only for the current one-minute window, and never logged.
 */
@Component
public class ScanLimiter {

    private static final long WINDOW_MILLIS = 60_000;
    private static final int MAX_KEYS = 20_000;

    private record Window(long start, int count) {}

    private final int perIp;
    private final int global;
    private final LongSupplier clock;
    private final byte[] salt = new byte[16];
    private final ConcurrentHashMap<Long, Window> perIpWindows = new ConcurrentHashMap<>();
    private final AtomicLong globalStart = new AtomicLong();
    private final AtomicLong globalCount = new AtomicLong();

    @Autowired
    public ScanLimiter(ScannerProperties properties) {
        this(properties.getPerIpPerMinute(), properties.getGlobalPerMinute(), System::currentTimeMillis);
    }

    public ScanLimiter(int perIp, int global, LongSupplier clockMillis) {
        this.perIp = perIp;
        this.global = global;
        this.clock = clockMillis;
        new SecureRandom().nextBytes(salt);
    }

    /** Counts one scan; throws 429 when this client or the whole scanner is over budget. */
    public void check(String clientIp) {
        long now = clock.getAsLong();
        long key = hash(clientIp == null ? "" : clientIp);
        boolean[] allowed = {true};
        if (perIpWindows.size() > MAX_KEYS) perIpWindows.entrySet().removeIf(e -> now - e.getValue().start() >= WINDOW_MILLIS);
        perIpWindows.compute(
                key,
                (k, w) -> {
                    if (w == null || now - w.start() >= WINDOW_MILLIS) return new Window(now, 1);
                    if (w.count() >= perIp) {
                        allowed[0] = false;
                        return w;
                    }
                    return new Window(w.start(), w.count() + 1);
                });
        if (!allowed[0]) throw limited();
        // Checked after the per-address budget: a client that is already over its own limit must not
        // keep burning the shared budget (one address could otherwise lock everyone else out).
        if (!globalAllows(now)) throw limited();
    }

    private boolean globalAllows(long now) {
        long start = globalStart.get();
        if (now - start >= WINDOW_MILLIS && globalStart.compareAndSet(start, now)) {
            globalCount.set(0);
        }
        return globalCount.incrementAndGet() <= global;
    }

    private static BusinessException limited() {
        return BusinessException.tooManyRequests(
                "Too many scans. Please wait a minute and try again.", "RATE_LIMITED");
    }

    private long hash(String ip) {
        try {
            MessageDigest md = MessageDigest.getInstance("SHA-256");
            md.update(salt);
            md.update(ip.getBytes(StandardCharsets.UTF_8));
            return ByteBuffer.wrap(md.digest()).getLong();
        } catch (NoSuchAlgorithmException e) {
            throw new IllegalStateException(e);
        }
    }
}
