package com.shadowtools.shared.aop;

import io.micrometer.core.instrument.MeterRegistry;
import io.micrometer.core.instrument.Timer;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.aspectj.lang.ProceedingJoinPoint;
import org.aspectj.lang.annotation.Around;
import org.aspectj.lang.annotation.Aspect;
import org.aspectj.lang.annotation.Pointcut;
import org.slf4j.MDC;
import org.springframework.stereotype.Component;

import java.util.concurrent.TimeUnit;

/**
 * Global AOP aspect that measures execution time across all feature controllers and services,
 * publishes Micrometer timers, and warns on slow operations (>= 500ms).
 */
@Aspect
@Component
@RequiredArgsConstructor
@Slf4j
public class ServicePerformanceAspect {

    private static final long SLOW_THRESHOLD_MS = 500L;

    private final MeterRegistry meterRegistry;

    @Pointcut("execution(* com.shadowtools.features..controller..*(..))")
    public void controllerLayer() {}

    @Pointcut("execution(* com.shadowtools.features..service..*(..)) || bean(workerClient)")
    public void serviceLayer() {}

    /** Measures controller and service execution time. */
    @Around("controllerLayer() || serviceLayer()")
    public Object measureExecution(ProceedingJoinPoint pjp) throws Throwable {
        long startNs = System.nanoTime();
        String className = pjp.getSignature().getDeclaringType().getSimpleName();
        String methodName = pjp.getSignature().getName();
        String layer = className.endsWith("Controller") ? "controller" : "service";
        try {
            return pjp.proceed();
        } finally {
            long elapsedNs = System.nanoTime() - startNs;
            long elapsedMs = TimeUnit.NANOSECONDS.toMillis(elapsedNs);
            Timer.builder("shadowtools.execution.time")
                    .tag("layer", layer)
                    .tag("class", className)
                    .tag("method", methodName)
                    .register(meterRegistry)
                    .record(elapsedNs, TimeUnit.NANOSECONDS);
            if (elapsedMs >= SLOW_THRESHOLD_MS) {
                log.warn(
                        "Slow {} {}.{} durationMs={} requestId={}",
                        layer,
                        className,
                        methodName,
                        elapsedMs,
                        MDC.get("requestId"));
            }
        }
    }
}
