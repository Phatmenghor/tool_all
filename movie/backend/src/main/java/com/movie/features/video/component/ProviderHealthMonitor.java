package com.movie.features.video.component;

import static com.movie.shared.constant.VideoConstants.*;

import com.movie.config.VideoIntegrationProperties;
import com.movie.features.video.repository.VideoQueries;
import com.movie.features.video.repository.VideoRepository;
import com.movie.shared.component.VideoProviderHttp;

import lombok.Value;
import lombok.extern.slf4j.Slf4j;

import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;
import com.movie.exception.ApiException;
import org.springframework.transaction.annotation.Transactional;

import java.io.IOException;
import java.net.URI;
import java.util.function.IntPredicate;

/** Probes the provider hosts and records their health, on demand and on a schedule. */
@Slf4j
@Component
public class ProviderHealthMonitor {
    private static final int HTTP_OK = 200;
    private static final int HTTP_SERVER_ERROR = 500;

    private final VideoQueries queries;
    private final VideoRepository repository;
    private final VideoProviderHttp http;
    private final ApprovedOrigins origins;
    private final VideoIntegrationProperties properties;

    /** Wires the data access, the HTTP client and the configured endpoints. */
    public ProviderHealthMonitor(
            VideoQueries queries,
            VideoRepository repository,
            VideoProviderHttp http,
            ApprovedOrigins origins,
            VideoIntegrationProperties properties) {
        this.queries = queries;
        this.repository = repository;
        this.http = http;
        this.origins = origins;
        this.properties = properties;
    }

    /** Result of one probe: reachable or not, with a short machine code. */
    @Value
    public static class Probe {
        boolean up;
        String code;
    }

    /** Probes one provider by code. Never throws: every failure is a down result. */
    public Probe probe(String code) {
        try {
            return switch (code) {
                case DAILYMOTION ->
                        probeEndpoint(
                                properties.getDailymotion().getApiUrl() + "/videos?limit=1",
                                false,
                                status -> status == HTTP_OK);
                case RUMBLE ->
                        probeEndpoint(
                                properties.getRumble().getHomeUrl(),
                                false,
                                status -> status < HTTP_SERVER_ERROR);
                default -> probePeerTube();
            };
        } catch (ApiException exception) {
            log.warn("Provider {} probe blocked ({})", code, exception.code());
            return new Probe(false, "blocked_address");
        } catch (IOException exception) {
            log.warn("Provider {} unreachable: {}", code, exception.getClass().getSimpleName());
            return new Probe(false, "unreachable");
        } catch (InterruptedException exception) {
            Thread.currentThread().interrupt();
            return new Probe(false, "interrupted");
        }
    }

    /** Stores the health row for a provider from a probe result. */
    public void record(long providerId, Probe probe) {
        String outcome =
                probe.isUp()
                        ? "UP"
                        : NO_INSTANCE_CONFIGURED.equals(probe.getCode()) ? "UNKNOWN" : "FAILED";
        queries.saveHealth(
                providerId,
                outcome,
                properties.getSchedule().getProviderFailureThreshold(),
                probe.isUp() ? null : probe.getCode());
    }

    /** Commits both manual test results in a single short transaction after the probe. */
    @Transactional
    public java.util.Map<String, Object> recordManual(long id, Probe probe) {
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
            record(provider.getProviderId(), probe(provider.getProviderCode()));
        }
    }

    private Probe probeEndpoint(String url, boolean checkAddress, IntPredicate isUp)
            throws IOException, InterruptedException {
        int status = http.status(URI.create(url), checkAddress);
        return new Probe(isUp.test(status), "http_" + status);
    }

    private Probe probePeerTube() throws IOException, InterruptedException {
        var approved = origins.all();
        if (approved.isEmpty()) return new Probe(false, NO_INSTANCE_CONFIGURED);

        Probe last = new Probe(false, "unreachable");
        for (String origin : approved) {
            try {
                last = probeEndpoint(origin + "/api/v1/config", true, status -> status == HTTP_OK);
                if (last.isUp()) return last;
            } catch (IOException unavailable) {
                last = new Probe(false, "unreachable");
            } catch (ApiException blocked) {
                last = new Probe(false, "blocked_address");
            }
        }
        return last;
    }
}
