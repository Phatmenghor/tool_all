package com.shadowtools.free.features.quotas.component;

import com.shadowtools.free.features.quotas.repository.RequestStatsRepository;
import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import java.io.IOException;
import java.time.Clock;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneOffset;
import lombok.RequiredArgsConstructor;
import org.springframework.core.annotation.Order;
import org.springframework.stereotype.Component;
import org.springframework.web.filter.OncePerRequestFilter;
import org.springframework.web.servlet.HandlerMapping;

/**
 * Counts each sandbox request by day, method, route and status so students can see their own
 * statistics. Only requests that carried a valid API key are recorded; the key itself is never stored.
 */
@Component
@Order(10)
@RequiredArgsConstructor
public class RequestStatsFilter extends OncePerRequestFilter {

    /** Request attribute set by {@code SandboxAccess} once the API key is verified. */
    public static final String BOX_ATTRIBUTE = "free.box";

    private final RequestStatsRepository stats;
    private final Clock clock;

    @Override
    protected void doFilterInternal(HttpServletRequest request, HttpServletResponse response, FilterChain chain)
            throws ServletException, IOException {
        long started = System.nanoTime();
        try {
            chain.doFilter(request, response);
        } finally {
            record(request, response.getStatus(), (System.nanoTime() - started) / 1_000_000);
        }
    }

    private void record(HttpServletRequest request, int status, long millis) {
        // Only requests with a verified key are counted
        if (!(request.getAttribute(BOX_ATTRIBUTE) instanceof Long box) || box <= 0) {
            return;
        }

        // Count against the route pattern (never the raw URL) so counters stay few
        Object pattern = request.getAttribute(HandlerMapping.BEST_MATCHING_PATTERN_ATTRIBUTE);
        String endpoint = String.valueOf(pattern == null ? request.getRequestURI() : pattern);
        String day = LocalDate.ofInstant(Instant.ofEpochMilli(clock.millis()), ZoneOffset.UTC).toString();
        try {
            stats.record(box, day, request.getMethod(), endpoint, status, millis);
        } catch (RuntimeException ignored) {
            // Statistics must never fail a request (the key may have been deleted meanwhile)
        }
    }
}
