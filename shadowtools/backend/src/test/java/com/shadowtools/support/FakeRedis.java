package com.shadowtools.support;

import org.springframework.data.redis.core.StringRedisTemplate;
import org.springframework.data.redis.core.ValueOperations;
import org.springframework.data.redis.core.script.RedisScript;

import java.lang.reflect.Proxy;
import java.time.Clock;
import java.time.Duration;
import java.util.List;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.TimeUnit;

/** A Redis stand-in for tests: keeps keys in a map and expires them on the given clock. */
public class FakeRedis extends StringRedisTemplate {

    private record Entry(String value, long expiresAt) {}

    private static final long NEVER = Long.MAX_VALUE;

    private final Map<String, Entry> store = new ConcurrentHashMap<>();
    private final Clock clock;
    private final ValueOperations<String, String> values;

    public FakeRedis(Clock clock) {
        super();
        this.clock = clock;
        this.values =
                (ValueOperations<String, String>)
                        Proxy.newProxyInstance(
                                getClass().getClassLoader(),
                                new Class<?>[] {ValueOperations.class},
                                (proxy, method, args) -> invoke(method.getName(), args));
    }

    private Object invoke(String name, Object[] args) {
        String key = (String) args[0];
        long now = clock.millis();
        Entry current = live(key, now);
        switch (name) {
            case "get":
                return current == null ? null : current.value();
            case "set":
                store.put(key, new Entry((String) args[1], expiry(args, now)));
                return null;
            case "setIfAbsent":
                if (current != null) return false;
                store.put(key, new Entry((String) args[1], expiry(args, now)));
                return true;
            case "increment":
                long next = current == null ? 1 : Long.parseLong(current.value()) + 1;
                store.put(key, new Entry(String.valueOf(next), current == null ? NEVER : current.expiresAt()));
                return next;
            default:
                return null;
        }
    }

    private long expiry(Object[] args, long now) {
        for (Object arg : args) {
            if (arg instanceof Duration ttl) return now + ttl.toMillis();
            if (arg instanceof Long amount && args.length == 4) {
                return now + ((TimeUnit) args[3]).toMillis(amount);
            }
        }
        return NEVER;
    }

    private Entry live(String key, long now) {
        Entry entry = store.get(key);
        if (entry != null && entry.expiresAt() <= now) {
            store.remove(key);
            return null;
        }
        return entry;
    }

    @Override
    public ValueOperations<String, String> opsForValue() {
        return values;
    }

    @Override
    public Boolean hasKey(String key) {
        return live(key, clock.millis()) != null;
    }

    @Override
    public Boolean delete(String key) {
        return store.remove(key) != null;
    }

    @Override
    public Boolean expire(String key, Duration ttl) {
        Entry entry = live(key, clock.millis());
        if (entry == null) return false;
        store.put(key, new Entry(entry.value(), clock.millis() + ttl.toMillis()));
        return true;
    }

    @Override
    public Long getExpire(String key, TimeUnit unit) {
        Entry entry = live(key, clock.millis());
        if (entry == null) return -2L;
        if (entry.expiresAt() == NEVER) return -1L;
        return unit.convert(entry.expiresAt() - clock.millis() + 999, TimeUnit.MILLISECONDS);
    }

    @Override
    public <T> T execute(RedisScript<T> script, List<String> keys, Object... args) {
        return null;
    }
}
