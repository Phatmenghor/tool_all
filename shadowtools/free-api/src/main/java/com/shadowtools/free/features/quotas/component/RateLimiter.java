package com.shadowtools.free.features.quotas.component;

import com.shadowtools.free.features.quotas.repository.PolicyRepository;
import java.time.Clock;
import java.util.HashMap;
import java.util.Map;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Component;
import static com.shadowtools.free.exception.ApiException.require;

/**
 * Refuses (429) the requests of a scope over the limit within one second. Counts are kept in memory, so a flood is
 * turned away without writing to the database; each running instance counts on its own.
 */
@Component
@RequiredArgsConstructor
public class RateLimiter {

    private final PolicyRepository policies;
    private final Clock clock;
    private final Map<String, Integer> hits = new HashMap<>();
    private long second = -1;
    private int limit;

    /** Counts one request of {@code scope}; returns how many more fit in this second, or throws 429. */
    public synchronized int consume(String scope) {
        long now = clock.millis() / 1000;
        if (now != second) {
            // a new second starts everyone at zero and picks up a changed limit
            limit = policies.current().getRequestsPerSecond();
            second = now;
            hits.clear();
        }
        int count = hits.merge(scope, 1, Integer::sum);
        require(count <= limit, 429, "RATE_LIMIT_EXCEEDED");

        return limit - count;
    }

    /** Forgets the current second, including the limit read for it. */
    public synchronized void reset() {
        second = -1;
        hits.clear();
    }
}
