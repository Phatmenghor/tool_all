package com.shadowtools.free.features.quotas.component;

import com.shadowtools.free.exception.ApiException;
import com.shadowtools.free.features.quotas.models.Policy;
import com.shadowtools.free.features.quotas.repository.PolicyRepository;
import java.time.Clock;
import java.time.Instant;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import static org.assertj.core.api.Assertions.assertThat;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.times;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

class RateLimiterTest {

    private final PolicyRepository policies = mock(PolicyRepository.class);
    private final Clock clock = mock(Clock.class);
    private final RateLimiter limiter = new RateLimiter(policies, clock);
    private final Policy policy = new Policy();

    @BeforeEach
    void twoPerSecond() {
        policy.setRequestsPerSecond(2);
        when(policies.current()).thenReturn(policy);
        at(1_000);
    }

    private void at(long millis) {
        when(clock.millis()).thenReturn(millis);
        when(clock.instant()).thenReturn(Instant.ofEpochMilli(millis));
    }

    @Test
    void theRequestOverTheLimitIsRefusedAndOtherScopesAreUntouched() {
        assertThat(limiter.consume("a")).isEqualTo(1);
        assertThat(limiter.consume("a")).isZero();

        ApiException refused = assertThrows(ApiException.class, () -> limiter.consume("a"));

        assertThat(refused.getStatus()).isEqualTo(429);
        assertThat(refused.getMessage()).isEqualTo("RATE_LIMIT_EXCEEDED");
        assertThat(limiter.consume("b")).isEqualTo(1);
    }

    @Test
    void theNextSecondStartsAgainWithTheCurrentLimit() {
        limiter.consume("a");
        limiter.consume("a");
        policy.setRequestsPerSecond(5);

        at(2_000);

        assertThat(limiter.consume("a")).isEqualTo(4);
        verify(policies, times(2)).current();
    }
}
