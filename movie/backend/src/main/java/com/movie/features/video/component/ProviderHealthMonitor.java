package com.movie.features.video.component;

import static com.movie.shared.constant.VideoConstants.*;

import com.movie.config.VideoIntegrationProperties;
import com.movie.features.middleware.providers.dto.ProviderProbe;
import com.movie.features.middleware.providers.service.VideoProviderIntegration;
import com.movie.features.video.repository.VideoQueries;
import com.movie.features.video.repository.VideoRepository;

import lombok.RequiredArgsConstructor;

import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;

import java.util.Map;
import java.util.Set;
import java.util.UUID;

/** Probes the provider hosts and records their health, on demand and on a schedule. */
@Component
@RequiredArgsConstructor
public class ProviderHealthMonitor {

    private final VideoQueries queries;
    private final VideoRepository repository;
    private final VideoProviderIntegration integration;
    private final ApprovedOrigins origins;
    private final VideoIntegrationProperties properties;

    /** Probes a provider before its health is written to the database. */
    public ProviderProbe probe(String code) {
        return integration.probe(code, PEERTUBE.equals(code) ? origins.all() : Set.of());
    }

    /** Stores the health row for a provider from a probe result. */
    private void record(UUID providerId, ProviderProbe probe) {
        String outcome =
                probe.isUp()
                        ? "UP"
                        : ProviderProbe.NO_INSTANCE_CONFIGURED.equals(probe.getCode())
                                ? "UNKNOWN"
                                : "FAILED";
        queries.saveHealth(
                providerId,
                outcome,
                properties.getSchedule().getProviderFailureThreshold(),
                probe.isUp() ? null : probe.getCode());
    }

    /** Commits both manual test results in a single short transaction after the probe. */
    @Transactional
    public Map<String, Object> recordManual(UUID id, ProviderProbe probe) {
        // Acquire the provider row before writing its health row.
        queries.updateConnection(id, probe.isUp() ? "OK" : "FAILED");
        record(id, probe);
        return repository.provider(id);
    }

    /** Scheduled monitoring: one lightweight request per active provider per interval. */
    @Scheduled(
            fixedDelayString = "${app.video.schedule.health-interval-ms}",
            initialDelayString = "${app.video.schedule.health-initial-delay-ms}")
    void checkHealth() {
        for (var provider : repository.enabledProviders()) {
            record(provider.getId(), probe(provider.getProviderCode()));
        }
    }
}
