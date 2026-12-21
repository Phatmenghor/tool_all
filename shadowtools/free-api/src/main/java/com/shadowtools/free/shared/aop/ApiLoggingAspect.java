package com.shadowtools.free.shared.aop;

import lombok.extern.slf4j.Slf4j;
import org.aspectj.lang.ProceedingJoinPoint;
import org.aspectj.lang.annotation.Around;
import org.aspectj.lang.annotation.Aspect;
import org.springframework.http.ResponseEntity;
import org.springframework.stereotype.Component;

@Aspect
@Slf4j
@Component
public class ApiLoggingAspect {
    @Around("within(@org.springframework.web.bind.annotation.RestController com.shadowtools.free.features..*)")
    public Object logOperation(ProceedingJoinPoint operation) throws Throwable {
        long start = System.nanoTime();
        try {
            Object value = operation.proceed();
            int status = value instanceof ResponseEntity<?> response ? response.getStatusCode().value() : 200;
            log.debug("{} status={} elapsedMs={}", operation.getSignature().toShortString(), status, elapsed(start));
            return value;
        } catch (Throwable failure) {
            log.debug("{} failure={} elapsedMs={}", operation.getSignature().toShortString(),
                    failure.getClass().getSimpleName(), elapsed(start));
            throw failure;
        }
    }

    private long elapsed(long start) {
        return (System.nanoTime() - start) / 1_000_000;
    }
}
