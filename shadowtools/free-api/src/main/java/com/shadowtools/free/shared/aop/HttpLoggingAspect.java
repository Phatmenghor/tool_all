package com.shadowtools.free.shared.aop;

import jakarta.servlet.http.HttpServletRequest;
import java.util.concurrent.TimeUnit;
import lombok.extern.slf4j.Slf4j;
import org.aspectj.lang.ProceedingJoinPoint;
import org.aspectj.lang.annotation.Around;
import org.aspectj.lang.annotation.Aspect;
import org.springframework.http.ResponseEntity;
import org.springframework.stereotype.Component;
import org.springframework.web.context.request.RequestContextHolder;
import org.springframework.web.context.request.ServletRequestAttributes;

/**
 * Logs every controller call with its method, path, outcome and duration.
 * Request bodies, headers and query strings are never logged, so API keys and tokens cannot leak.
 */
@Aspect
@Component
@Slf4j
public class HttpLoggingAspect {

    /** Wraps every public controller method. */
    @Around("execution(public * com.shadowtools.free.features..controller..*(..))")
    public Object logCall(ProceedingJoinPoint pjp) throws Throwable {
        // Skip all work when info logging is off
        if (!log.isInfoEnabled()) {
            return pjp.proceed();
        }

        // Read only the method and the path (never the query string)
        HttpServletRequest request = currentRequest();
        String method = request == null ? "-" : request.getMethod();
        String path = request == null ? "-" : request.getRequestURI();

        long start = System.nanoTime();
        try {
            Object result = pjp.proceed();
            Object outcome = result instanceof ResponseEntity<?> response ? response.getStatusCode().value() : "success";
            log.info("API {} {} outcome={} durationMs={}", method, path, outcome, elapsedMs(start));

            return result;
        } catch (Throwable error) {
            log.info("API {} {} failureType={} durationMs={}", method, path, error.getClass().getSimpleName(), elapsedMs(start));
            throw error;
        }
    }

    private static long elapsedMs(long start) {
        return TimeUnit.NANOSECONDS.toMillis(System.nanoTime() - start);
    }

    private static HttpServletRequest currentRequest() {
        return RequestContextHolder.getRequestAttributes() instanceof ServletRequestAttributes attributes
                ? attributes.getRequest()
                : null;
    }
}
