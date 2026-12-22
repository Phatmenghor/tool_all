package com.shadowtools.free.features.quotas.component;

import com.shadowtools.free.features.auth.repository.AuthSessionRepository;
import java.time.Clock;
import lombok.RequiredArgsConstructor;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;

/** Hourly removal of request counters and sign-in tokens that can no longer matter. */
@Component
@RequiredArgsConstructor
public class QuotaCleaner {

    private final RateLimiter limiter;
    private final AuthSessionRepository sessions;
    private final Clock clock;

    @Scheduled(fixedDelay = 3_600_000)
    @Transactional
    public void prune() {
        limiter.prune();
        sessions.deleteExpired(clock.millis());
    }
}
