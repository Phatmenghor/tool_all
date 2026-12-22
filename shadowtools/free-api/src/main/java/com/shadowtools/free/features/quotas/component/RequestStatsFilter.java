package com.shadowtools.free.features.quotas.component;

import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import java.io.IOException;
import java.time.Clock;
import java.time.LocalDate;
import java.time.ZoneOffset;
import lombok.RequiredArgsConstructor;
import org.springframework.core.annotation.Order;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Component;
import org.springframework.web.filter.OncePerRequestFilter;
import org.springframework.web.servlet.HandlerMapping;

/**
 * Counts each sandbox request by day, method, route and status so students can see their own
 * statistics. Only requests that carried a valid API key are recorded; the key itself is never
 * stored.
 */
@Component
@Order(10)
@RequiredArgsConstructor
public class RequestStatsFilter extends OncePerRequestFilter {
    /** Request attribute set by {@code SandboxAccess} once the API key is verified. */
    public static final String BOX_ATTRIBUTE = "free.box";

    private static final int MAX_ENDPOINT = 200;

    private final JdbcTemplate db;
    private final Clock clock;

    @Override
    protected void doFilterInternal(
            HttpServletRequest request, HttpServletResponse response, FilterChain chain)
            throws ServletException, IOException {
        long started = System.nanoTime();
        try {
            chain.doFilter(request, response);
        } finally {
            record(request, response.getStatus(), (System.nanoTime() - started) / 1_000_000);
        }
    }

    private void record(HttpServletRequest request, int status, long millis) {
        if (!(request.getAttribute(BOX_ATTRIBUTE) instanceof Long box) || box <= 0) return;
        Object pattern = request.getAttribute(HandlerMapping.BEST_MATCHING_PATTERN_ATTRIBUTE);
        String endpoint = String.valueOf(pattern == null ? request.getRequestURI() : pattern);
        if (endpoint.length() > MAX_ENDPOINT) endpoint = endpoint.substring(0, MAX_ENDPOINT);
        String day = LocalDate.now(clock.withZone(ZoneOffset.UTC)).toString();
        try {
            int changed =
                    db.update(
                            "update request_stats set hits=hits+1,millis=millis+? where box_id=?"
                                    + " and stat_day=? and method=? and endpoint=? and status=?",
                            millis, box, day, request.getMethod(), endpoint, status);
            if (changed == 0)
                db.update(
                        "insert into request_stats(box_id,stat_day,method,endpoint,status,hits,millis)"
                                + " values(?,?,?,?,?,1,?)",
                        box, day, request.getMethod(), endpoint, status, millis);
        } catch (RuntimeException ignored) {
            // statistics must never fail a request (the key may have been deleted meanwhile)
        }
    }
}
