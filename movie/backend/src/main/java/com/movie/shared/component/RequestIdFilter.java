package com.movie.shared.component;

import com.movie.shared.aop.LogSanitizer;

import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;

import lombok.extern.slf4j.Slf4j;

import org.slf4j.MDC;
import org.springframework.core.Ordered;
import org.springframework.core.annotation.Order;
import org.springframework.stereotype.Component;
import org.springframework.web.filter.OncePerRequestFilter;

import java.io.IOException;
import java.util.UUID;
import java.util.concurrent.TimeUnit;

/** Puts a short trace id in the log context of every request and echoes it as X-Request-Id. */
@Slf4j
@Component
@Order(Ordered.HIGHEST_PRECEDENCE)
public class RequestIdFilter extends OncePerRequestFilter {
    /** Response header carrying the trace id. */
    public static final String HEADER = "X-Request-Id";

    /** Log context key used by the log pattern. */
    public static final String MDC_KEY = "traceId";

    private static final int TRACE_ID_LENGTH = 8;

    @Override
    protected void doFilterInternal(
            HttpServletRequest request, HttpServletResponse response, FilterChain chain)
            throws ServletException, IOException {
        String traceId = UUID.randomUUID().toString().substring(0, TRACE_ID_LENGTH);
        MDC.put(MDC_KEY, traceId);
        response.setHeader(HEADER, traceId);
        long started = System.nanoTime();
        try {
            chain.doFilter(request, response);
        } finally {
            if (request.getRequestURI().startsWith(request.getContextPath() + "/api/")) {
                log.info(
                        "API {} {} status={} durationMs={}",
                        request.getMethod(),
                        LogSanitizer.pathOnly(request.getRequestURI()),
                        response.getStatus(),
                        TimeUnit.NANOSECONDS.toMillis(
                                System.nanoTime() - started));
            }
            MDC.remove(MDC_KEY);
        }
    }
}
