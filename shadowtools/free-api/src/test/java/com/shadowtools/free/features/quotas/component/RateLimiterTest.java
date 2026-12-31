package com.shadowtools.free.features.quotas.component;

import static org.assertj.core.api.Assertions.assertThat;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import com.shadowtools.free.config.RateLimitProperties;
import com.shadowtools.free.exception.ApiException;
import com.shadowtools.free.features.quotas.models.Counter;
import com.shadowtools.free.features.quotas.models.CounterId;
import com.shadowtools.free.features.quotas.repository.CounterRepository;
import java.time.Clock;
import java.time.Instant;
import java.time.ZoneOffset;
import java.util.Map;
import java.util.Optional;
import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;

class RateLimiterTest {

    private static final long NOW = 1_800_000_030_000L;

    private final CounterRepository counters = mock(CounterRepository.class);
    private final RateLimitProperties limits = new RateLimitProperties();
    private final RateLimiter limiter = new RateLimiter(counters, limits, Clock.fixed(Instant.ofEpochMilli(NOW), ZoneOffset.UTC));

    private RateLimitProperties.Budget budget(int requests, int seconds) {
        RateLimitProperties.Budget budget = new RateLimitProperties.Budget();
        budget.setRequests(requests);
        budget.setSeconds(seconds);

        return budget;
    }

    @Test
    void theFirstRequestOpensACounterInTheCurrentWindow() {
        when(counters.findById(new CounterId("60000-a", NOW / 60_000 * 60_000))).thenReturn(Optional.empty());

        int left = limiter.consume("a", 60_000, 5);

        ArgumentCaptor<Counter> saved = ArgumentCaptor.forClass(Counter.class);
        verify(counters).save(saved.capture());
        assertThat(saved.getValue().getHits()).isEqualTo(1);
        assertThat(left).isEqualTo(4);
    }

    @Test
    void theRequestOverTheLimitIsRefused() {
        Counter full = new Counter();
        full.setHits(5);
        when(counters.findById(new CounterId("60000-a", NOW / 60_000 * 60_000))).thenReturn(Optional.of(full));

        ApiException refused = assertThrows(ApiException.class, () -> limiter.consume("a", 60_000, 5));

        assertThat(refused.getStatus()).isEqualTo(429);
        assertThat(refused.getMessage()).isEqualTo("RATE_LIMIT_EXCEEDED");
    }

    @Test
    void pruneRemovesOnlyCountersOlderThanTheLongestWindow() {
        limits.setFallback(budget(10, 60));
        limits.setRoutes(Map.of("GET /x", budget(1, 7 * 86_400)));

        limiter.prune();

        ArgumentCaptor<Long> before = ArgumentCaptor.forClass(Long.class);
        verify(counters).deleteOlderThan(before.capture());
        assertThat(before.getValue()).isEqualTo(NOW - 7 * 86_400_000L);
    }
}
