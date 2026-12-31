package com.shadowtools.free.features.quotas.component;

import static com.shadowtools.free.exception.ApiException.require;

import com.shadowtools.free.config.RateLimitProperties;
import com.shadowtools.free.config.RateLimitProperties.Budget;
import com.shadowtools.free.features.quotas.models.Counter;
import com.shadowtools.free.features.quotas.models.CounterId;
import com.shadowtools.free.features.quotas.repository.CounterRepository;
import com.shadowtools.free.shared.component.DigestHasher;
import com.shadowtools.free.shared.constant.TimeConstants;
import java.time.Clock;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Component;

/** Counts requests per scope and time window and refuses the ones over the limit (429). */
@Component
@RequiredArgsConstructor
public class RateLimiter {

    private final CounterRepository counters;
    private final RateLimitProperties limits;
    private final Clock clock;

    /** Counts one request of {@code scope}; returns how many more fit in the window, or throws 429. */
    public int consume(String scope, long duration, int limit) {
        long start = clock.millis() / duration * duration;
        CounterId id = new CounterId(duration + "-" + scope, start);

        // The first request of a window opens a counter; later ones add to it
        Counter counter = counters.findById(id).orElseGet(() -> open(id));
        long next = counter.getHits() + 1;
        require(next <= limit, 429, "RATE_LIMIT_EXCEEDED");
        counter.setHits(next);
        counters.save(counter);

        return limit - (int) next;
    }

    /** Counts one request against the budget of its route ("GET /api/v1/..."), or the fallback budget. */
    public int consumeRoute(String route, String scope) {
        Budget budget = limits.getRoutes().get(route);
        String name = route;
        if (budget == null) {
            name = "fallback";
            budget = limits.getFallback();
        }

        return consume("route" + DigestHasher.hash(name + ":" + scope), budget.getSeconds() * 1000L, budget.getRequests());
    }

    /** Removes counters nobody can still hit: older than a day and than the longest route window. */
    public void prune() {
        long longestSeconds = limits.getFallback().getSeconds();
        for (Budget budget : limits.getRoutes().values()) {
            longestSeconds = Math.max(longestSeconds, budget.getSeconds());
        }
        long retention = Math.max(TimeConstants.DAY, longestSeconds * 1000L);
        counters.deleteOlderThan(clock.millis() - retention);
    }

    private Counter open(CounterId id) {
        Counter counter = new Counter();
        counter.setScopeKey(id.getScopeKey());
        counter.setWindowStart(id.getWindowStart());

        return counter;
    }
}
