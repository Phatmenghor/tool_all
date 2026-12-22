package com.shadowtools.free.config;

import lombok.extern.slf4j.Slf4j;
import org.aspectj.lang.ProceedingJoinPoint;
import org.aspectj.lang.annotation.Around;
import org.aspectj.lang.annotation.Aspect;
import org.springframework.http.ResponseEntity;
import org.springframework.stereotype.Component;

/** Logs the outcome and duration of controller calls. */
@Aspect
@Slf4j
@Component
public class ApiLoggingAspect {
    @Around("execution(public * com.shadowtools.free.features..controller.*Controller.*(..))")
    public Object logOperation(ProceedingJoinPoint operation) throws Throwable {
        long start = System.nanoTime();
        try {
            Object value = operation.proceed();
            String outcome =
                    value instanceof ResponseEntity<?> response
                            ? String.valueOf(response.getStatusCode().value())
                            : "success";
            log.info(
                    "API - {} outcome={} durationMs={}",
                    operation.getSignature().toShortString(),
                    outcome,
                    elapsed(start));
            return value;
        } catch (Throwable failure) {
            log.info(
                    "API - {} outcome=failure failureType={} durationMs={}",
                    operation.getSignature().toShortString(),
                    failure.getClass().getSimpleName(),
                    elapsed(start));
            throw failure;
        }
    }

    private long elapsed(long start) {
        return (System.nanoTime() - start) / 1_000_000;
    }
}
