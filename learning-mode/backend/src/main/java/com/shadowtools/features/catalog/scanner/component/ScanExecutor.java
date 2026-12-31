package com.shadowtools.features.catalog.scanner.component;

import com.shadowtools.exception.BusinessException;
import com.shadowtools.features.catalog.scanner.config.ScannerProperties;
import jakarta.annotation.PreDestroy;
import org.springframework.stereotype.Component;

import java.util.concurrent.ArrayBlockingQueue;
import java.util.concurrent.ExecutionException;
import java.util.concurrent.Future;
import java.util.concurrent.RejectedExecutionException;
import java.util.concurrent.ThreadFactory;
import java.util.concurrent.ThreadPoolExecutor;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.TimeoutException;
import java.util.concurrent.atomic.AtomicInteger;
import java.util.function.Function;
import java.util.function.Supplier;

/**
 * Bounded dedicated pool for all outbound scanner work. At most {@code workers} scans run, at
 * most {@code queueSize} wait, the rest are refused with SCAN_BUSY. Every scan has a hard
 * deadline: when it passes, the sockets are closed and the caller gets the fallback result.
 */
@Component
public class ScanExecutor {

    private static final long GRACE_MILLIS = 1_500;

    private final ThreadPoolExecutor pool;

    public ScanExecutor(ScannerProperties properties) {
        AtomicInteger counter = new AtomicInteger();
        ThreadFactory factory =
                runnable -> {
                    Thread t = new Thread(runnable, "scanner-" + counter.incrementAndGet());
                    t.setDaemon(true);
                    return t;
                };
        this.pool =
                new ThreadPoolExecutor(
                        properties.getWorkers(),
                        properties.getWorkers(),
                        30,
                        TimeUnit.SECONDS,
                        new ArrayBlockingQueue<>(Math.max(1, properties.getQueueSize())),
                        factory,
                        new ThreadPoolExecutor.AbortPolicy());
        this.pool.allowCoreThreadTimeOut(true);
    }

    public <T> T run(long deadlineMillis, Function<ScanSession, T> task, Supplier<T> onTimeout) {
        ScanSession session = new ScanSession(deadlineMillis);
        Future<T> future;
        try {
            future = pool.submit(() -> task.apply(session));
        } catch (RejectedExecutionException busy) {
            throw BusinessException.serviceUnavailable(
                    "The scanner is busy. Please try again in a moment.", "SCAN_BUSY");
        }
        try {
            return future.get(deadlineMillis + GRACE_MILLIS, TimeUnit.MILLISECONDS);
        } catch (TimeoutException late) {
            session.abort();
            future.cancel(true);
            return onTimeout.get();
        } catch (InterruptedException interrupted) {
            session.abort();
            future.cancel(true);
            Thread.currentThread().interrupt();
            return onTimeout.get();
        } catch (ExecutionException failed) {
            session.abort();
            Throwable cause = failed.getCause();
            // Only our own, target-free exceptions pass through; anything else could carry a target.
            if (cause instanceof BusinessException || cause instanceof ScanTargetException) {
                throw (RuntimeException) cause;
            }
            throw BusinessException.internal(
                    "The scan could not be completed.", "SCAN_FAILED");
        }
    }

    public int activeCount() {
        return pool.getActiveCount();
    }

    @PreDestroy
    void shutdown() {
        pool.shutdownNow();
    }
}
