package com.shadowtools.shared.logging;

import com.shadowtools.shared.constants.ApiPaths;

import com.shadowtools.shared.constants.HeaderNames;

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
import java.util.Set;
import java.util.UUID;

/**
 * First filter in the chain. Responsible for: - Generating / propagating X-Request-ID - Populating
 * MDC with: requestId, method, path - Measuring request duration - Logging structured access log
 * entry at INFO level - Clearing ALL MDC keys at the end of the request
 *
 * <p>JWTAuthenticationFilter adds userId/userType to MDC after this runs. MDC.clear() in the
 * finally block cleans up all keys.
 */
@Component
@Order(Ordered.HIGHEST_PRECEDENCE)
@Slf4j
public class RequestIdFilter extends OncePerRequestFilter {

    private static final java.util.regex.Pattern SAFE_ID = java.util.regex.Pattern.compile("[A-Za-z0-9._-]{1,64}");

    // Skip noisy health/metrics probes from access logs
    private static final Set<String> SKIP_PATHS =
            Set.of(
                    ApiPaths.ACTUATOR_HEALTH,
                    ApiPaths.ACTUATOR_HEALTH_LIVENESS,
                    ApiPaths.ACTUATOR_HEALTH_READINESS,
                    ApiPaths.ACTUATOR_PROMETHEUS);

    @Override
    protected void doFilterInternal(
            HttpServletRequest request, HttpServletResponse response, FilterChain chain)
            throws IOException, ServletException {

        String path = request.getRequestURI();

        // Pass through silently for probe paths
        if (SKIP_PATHS.contains(path)) {
            chain.doFilter(request, response);
            return;
        }

        String traceId = resolveOrGenerate(request);
        long start = System.currentTimeMillis();

        // Populate MDC — JWTAuthFilter will add userId/userType after authentication
        MDC.put("traceId", traceId);
        MDC.put("method", request.getMethod());
        MDC.put("path", path);

        // Echo back to caller for correlation
        response.setHeader(HeaderNames.REQUEST_ID, traceId);
        response.setHeader(HeaderNames.TRACE_ID, traceId);

        try {
            chain.doFilter(request, response);
        } finally {
            long duration = System.currentTimeMillis() - start;
            int status = response.getStatus();
            MDC.put("statusCode", String.valueOf(status));
            MDC.put("duration", String.valueOf(duration));

            String responseMessage = MDC.get("responseMessage");

            if (status >= 400 && responseMessage != null && !responseMessage.isBlank()) {
                if (status >= 500) {
                    log.error(
                            "{} {} → {} in {}ms — {}",
                            request.getMethod(),
                            path,
                            status,
                            duration,
                            responseMessage);
                } else {
                    log.warn(
                            "{} {} → {} in {}ms — {}",
                            request.getMethod(),
                            path,
                            status,
                            duration,
                            responseMessage);
                }
            } else {
                log.info("{} {} → {} in {}ms", request.getMethod(), path, status, duration);
            }

            // Single authoritative MDC.clear() — covers all keys set by this filter and by
            // JWTAuthFilter
            MDC.clear();
        }
    }

    private String resolveOrGenerate(HttpServletRequest request) {
        String incoming = request.getHeader(HeaderNames.REQUEST_ID);
        // The id is echoed in headers and written to logs, so only a short plain token is accepted
        // (a client could otherwise forge log lines or terminal escape sequences).
        return (incoming != null && SAFE_ID.matcher(incoming).matches()) ? incoming : UUID.randomUUID().toString();
    }
}
