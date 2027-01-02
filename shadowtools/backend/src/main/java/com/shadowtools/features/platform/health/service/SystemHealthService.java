package com.shadowtools.features.platform.health.service;

import com.shadowtools.config.AppProperties;
import com.shadowtools.features.platform.health.dto.response.SystemHealthResponse;
import java.lang.management.ManagementFactory;
import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.time.Duration;
import java.time.Instant;
import java.util.ArrayList;
import java.util.List;
import java.util.concurrent.CompletableFuture;
import java.util.concurrent.Executor;
import java.util.concurrent.Executors;
import java.util.concurrent.TimeUnit;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.actuate.health.HealthContributorRegistry;
import org.springframework.boot.actuate.health.HealthIndicator;
import org.springframework.boot.actuate.health.Status;
import org.springframework.stereotype.Service;

/** Live state of the backend and the services it depends on, measured on every call. */
@Service
public class SystemHealthService {

    static final String UP = "UP";
    static final String DOWN = "DOWN";

    private static final Duration CONNECT_TIMEOUT = Duration.ofSeconds(1);
    private static final Duration REQUEST_TIMEOUT = Duration.ofSeconds(2);
    private static final String HEALTH_PATH = "/actuator/health";
    /** A check that has not answered by now counts as DOWN, well before the browser gives up. */
    private static final Duration INDICATOR_TIMEOUT = Duration.ofSeconds(3);

    private final HttpClient client = HttpClient.newBuilder().connectTimeout(CONNECT_TIMEOUT).build();
    // a hung database call stays on its own virtual thread and does not hold the request
    private final Executor checks = Executors.newVirtualThreadPerTaskExecutor();
    private final HealthContributorRegistry registry;
    private final String freeApiUrl;
    private final String storageUrl;

    public SystemHealthService(
            HealthContributorRegistry registry,
            @Value("${app.free-api.internal-url}") String freeApiUrl,
            AppProperties properties) {
        this.registry = registry;
        this.freeApiUrl = withoutTrailingSlash(freeApiUrl);
        this.storageUrl = withoutTrailingSlash(properties.getMedia().getMiddlewareUrl());
    }

    public SystemHealthResponse check() {
        CompletableFuture<SystemHealthResponse.Service> freeApi = probe("freeApi", freeApiUrl);
        CompletableFuture<SystemHealthResponse.Service> storage = probe("storage", storageUrl);

        List<SystemHealthResponse.Service> services = new ArrayList<>();
        services.add(new SystemHealthResponse.Service("backend", UP, 0));
        CompletableFuture<SystemHealthResponse.Service> database = indicator("database", "db");
        CompletableFuture<SystemHealthResponse.Service> cache = indicator("cache", "redis");
        if (database != null) services.add(database.join());
        if (cache != null) services.add(cache.join());
        services.add(freeApi.join());
        services.add(storage.join());

        Runtime runtime = Runtime.getRuntime();
        return new SystemHealthResponse(
                Instant.now(),
                ManagementFactory.getRuntimeMXBean().getUptime() / 1000,
                services,
                new SystemHealthResponse.Capacity(
                        runtime.totalMemory() - runtime.freeMemory(), runtime.maxMemory()),
                disk());
    }

    // A check that is switched off has no indicator and is left out (null) rather than reported.
    private CompletableFuture<SystemHealthResponse.Service> indicator(String key, String name) {
        if (!(registry.getContributor(name) instanceof HealthIndicator indicator)) return null;
        long start = System.nanoTime();
        return CompletableFuture.supplyAsync(indicator::health, checks)
                .orTimeout(INDICATOR_TIMEOUT.toMillis(), TimeUnit.MILLISECONDS)
                .handle(
                        (health, failure) ->
                                new SystemHealthResponse.Service(
                                        key,
                                        failure == null && Status.UP.equals(health.getStatus()) ? UP : DOWN,
                                        millisSince(start)));
    }

    private SystemHealthResponse.Capacity disk() {
        if (!(registry.getContributor("diskSpace") instanceof HealthIndicator indicator)) return null;
        var details = indicator.getHealth(true).getDetails();
        if (details.get("total") instanceof Number total && details.get("free") instanceof Number free)
            return new SystemHealthResponse.Capacity(
                    total.longValue() - free.longValue(), total.longValue());
        return null;
    }

    private CompletableFuture<SystemHealthResponse.Service> probe(String key, String origin) {
        long start = System.nanoTime();
        try {
            HttpRequest request =
                    HttpRequest.newBuilder(URI.create(origin + HEALTH_PATH))
                            .timeout(REQUEST_TIMEOUT)
                            .GET()
                            .build();
            return client.sendAsync(request, HttpResponse.BodyHandlers.discarding())
                    .handle(
                            (response, failure) ->
                                    new SystemHealthResponse.Service(
                                            key,
                                            failure == null && response.statusCode() == 200 ? UP : DOWN,
                                            millisSince(start)));
        } catch (IllegalArgumentException e) {
            return CompletableFuture.completedFuture(new SystemHealthResponse.Service(key, DOWN, 0));
        }
    }

    private static String withoutTrailingSlash(String origin) {
        return origin.replaceAll("/+$", "");
    }

    private static long millisSince(long startNanos) {
        return Duration.ofNanos(System.nanoTime() - startNanos).toMillis();
    }
}
