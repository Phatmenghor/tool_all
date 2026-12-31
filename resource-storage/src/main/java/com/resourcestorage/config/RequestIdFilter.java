package com.resourcestorage.config;

import com.resourcestorage.shared.constant.Formats;
import com.resourcestorage.shared.constant.StorageHeaders;

import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;

import org.slf4j.MDC;
import org.springframework.core.Ordered;
import org.springframework.core.annotation.Order;
import org.springframework.stereotype.Component;
import org.springframework.web.filter.OncePerRequestFilter;

import java.io.IOException;
import java.util.UUID;

/** Puts a short trace id in the log context of every request and echoes it as X-Request-Id. */
@Component
@Order(Ordered.HIGHEST_PRECEDENCE)
public class RequestIdFilter extends OncePerRequestFilter {

    @Override
    protected void doFilterInternal(
            HttpServletRequest request, HttpServletResponse response, FilterChain chain)
            throws ServletException, IOException {
        String traceId = UUID.randomUUID().toString().substring(0, 8);

        MDC.put(Formats.TRACE_ID_MDC_KEY, traceId);
        response.setHeader(StorageHeaders.REQUEST_ID, traceId);

        try {
            chain.doFilter(request, response);
        } finally {
            MDC.remove(Formats.TRACE_ID_MDC_KEY);
        }
    }
}
