package com.movie.shared.aop;

import com.movie.shared.dto.ApiResponse;

import jakarta.servlet.http.HttpServletRequest;

import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;

import org.aspectj.lang.ProceedingJoinPoint;
import org.aspectj.lang.annotation.Around;
import org.aspectj.lang.annotation.Aspect;
import org.springframework.http.ResponseEntity;
import org.springframework.stereotype.Component;
import org.springframework.web.context.request.RequestContextHolder;
import org.springframework.web.context.request.ServletRequestAttributes;

import java.util.concurrent.TimeUnit;

/**
 * Logs every controller call (method, path without query, outcome, duration) and, at debug level,
 * the masked and truncated arguments. Service calls are logged at debug level only. Exception
 * messages and stack traces are never written here; the error handler owns that.
 */
@Slf4j
@Aspect
@Component
@RequiredArgsConstructor
public class ApiLoggingAspect {
    private final LogSanitizer sanitizer;

    /** Wraps every public method of a REST controller. */
    @Around("within(@org.springframework.web.bind.annotation.RestController com.movie..*)")
    public Object controller(ProceedingJoinPoint join) throws Throwable {
        return monitor(join, true);
    }

    /** Wraps every public service method of a feature. */
    @Around(
            "within(@org.springframework.stereotype.Service com.movie.features..*) &&"
                    + " execution(public * *(..))")
    public Object service(ProceedingJoinPoint join) throws Throwable {
        return monitor(join, false);
    }

    private Object monitor(ProceedingJoinPoint join, boolean api) throws Throwable {
        long started = System.nanoTime();
        String operation =
                api
                        ? requestLine() + " " + join.getSignature().toShortString()
                        : join.getSignature().toShortString();

        // Arguments are only formatted when debug logging is on.
        if (api && log.isDebugEnabled()) {
            log.debug("API request {} args=[{}]", operation, sanitizer.describe(join.getArgs()));
        }

        try {
            Object result = join.proceed();
            if (api) {
                log.info(
                        "API {} outcome={} durationMs={}",
                        operation,
                        outcome(result),
                        elapsed(started));
            } else {
                log.debug("Service {} outcome=success durationMs={}", operation, elapsed(started));
            }
            return result;
        } catch (Throwable error) {
            if (api) {
                log.info(
                        "API {} failureType={} durationMs={}",
                        operation,
                        error.getClass().getSimpleName(),
                        elapsed(started));
            } else {
                log.debug(
                        "Service {} failureType={} durationMs={}",
                        operation,
                        error.getClass().getSimpleName(),
                        elapsed(started));
            }
            throw error;
        }
    }

    private static String outcome(Object result) {
        if (result instanceof ResponseEntity<?> response) {
            return String.valueOf(response.getStatusCode().value());
        }
        if (result instanceof ApiResponse<?> response && !response.isSuccess()) return "failure";
        return "success";
    }

    private static String requestLine() {
        if (RequestContextHolder.getRequestAttributes()
                instanceof ServletRequestAttributes attributes) {
            HttpServletRequest request = attributes.getRequest();
            return request.getMethod() + " " + LogSanitizer.pathOnly(request.getRequestURI());
        }
        return "-";
    }

    private static long elapsed(long started) {
        return TimeUnit.NANOSECONDS.toMillis(System.nanoTime() - started);
    }
}
