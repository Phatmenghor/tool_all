package com.shadowtools.free.shared.aop;

import io.micrometer.core.instrument.MeterRegistry;
import io.micrometer.core.instrument.Timer;
import java.util.concurrent.TimeUnit;
import lombok.extern.slf4j.Slf4j;
import org.aspectj.lang.ProceedingJoinPoint;
import org.aspectj.lang.annotation.Around;
import org.aspectj.lang.annotation.Aspect;
import org.springframework.beans.factory.ObjectProvider;
import org.springframework.stereotype.Component;

/**
 * Times every service call, publishes a Micrometer timer when a registry exists and warns about
 * slow operations. Arguments are never logged.
 */
@Aspect
@Component
@Slf4j
public class ServicePerformanceAspect {

    private static final long SLOW_THRESHOLD_MS = 500L;

    private final ObjectProvider<MeterRegistry> registry;

    public ServicePerformanceAspect(ObjectProvider<MeterRegistry> registry) {
        this.registry = registry;
    }

    /** Wraps every service method (interfaces and implementations). */
    @Around("execution(* com.shadowtools.free.features..service..*(..))")
    public Object measure(ProceedingJoinPoint pjp) throws Throwable {
        long startNs = System.nanoTime();
        try {
            return pjp.proceed();
        } finally {
            long elapsedNs = System.nanoTime() - startNs;
            String className = pjp.getSignature().getDeclaringType().getSimpleName();
            String methodName = pjp.getSignature().getName();

            // Publish a timer when metrics are available
            MeterRegistry meters = registry.getIfAvailable();
            if (meters != null) {
                Timer.builder("free.service.time")
                        .tag("class", className)
                        .tag("method", methodName)
                        .register(meters)
                        .record(elapsedNs, TimeUnit.NANOSECONDS);
            }

            // Warn about slow calls
            long elapsedMs = TimeUnit.NANOSECONDS.toMillis(elapsedNs);
            if (elapsedMs >= SLOW_THRESHOLD_MS) {
                log.warn("Slow service {}.{} durationMs={}", className, methodName, elapsedMs);
            }
        }
    }
}
