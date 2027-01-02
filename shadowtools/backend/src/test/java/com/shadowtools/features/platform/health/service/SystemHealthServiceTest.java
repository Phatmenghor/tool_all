package com.shadowtools.features.platform.health.service;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;

import com.shadowtools.config.AppProperties;
import com.shadowtools.features.platform.health.dto.response.SystemHealthResponse;
import com.sun.net.httpserver.HttpServer;
import java.net.InetSocketAddress;
import java.util.Map;
import java.util.concurrent.CountDownLatch;
import java.util.stream.Collectors;
import org.junit.jupiter.api.Test;
import org.springframework.boot.actuate.health.Health;
import org.springframework.boot.actuate.health.HealthContributorRegistry;
import org.springframework.boot.actuate.health.HealthIndicator;

class SystemHealthServiceTest {

    @Test
    void aHungDatabaseIsDownAndSlashesInOriginsDoNotBreakTheProbe() throws Exception {
        HttpServer server = HttpServer.create(new InetSocketAddress("127.0.0.1", 0), 0);
        server.createContext(
                "/",
                exchange -> {
                    boolean health = "/actuator/health".equals(exchange.getRequestURI().getPath());
                    exchange.sendResponseHeaders(health ? 200 : 404, -1);
                    exchange.close();
                });
        server.start();
        CountDownLatch release = new CountDownLatch(1);
        try {
            String origin = "http://127.0.0.1:" + server.getAddress().getPort() + "//";
            HealthContributorRegistry registry = mock(HealthContributorRegistry.class);
            HealthIndicator hung =
                    () -> {
                        try {
                            release.await();
                        } catch (InterruptedException e) {
                            Thread.currentThread().interrupt();
                        }
                        return Health.up().build();
                    };
            when(registry.getContributor("db")).thenReturn(hung);
            AppProperties.Media media = new AppProperties.Media();
            media.setMiddlewareUrl(origin);
            AppProperties properties = new AppProperties();
            properties.setMedia(media);

            Map<String, String> states =
                    new SystemHealthService(registry, origin, properties)
                            .check().services().stream()
                                    .collect(
                                            Collectors.toMap(
                                                    SystemHealthResponse.Service::key,
                                                    SystemHealthResponse.Service::status));

            assertThat(states)
                    .containsEntry("database", "DOWN")
                    .containsEntry("freeApi", "UP")
                    .containsEntry("storage", "UP");
        } finally {
            release.countDown();
            server.stop(0);
        }
    }
}
