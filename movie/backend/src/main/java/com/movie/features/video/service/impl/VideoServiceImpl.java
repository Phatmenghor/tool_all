package com.movie.features.video.service.impl;

import static com.movie.shared.constant.VideoConstants.*;

import com.movie.config.VideoIntegrationProperties;
import com.movie.exception.ApiException;
import com.movie.features.video.component.ApprovedOrigins;
import com.movie.features.video.component.PlaybackEvents;
import com.movie.features.video.component.ProviderHealthMonitor;
import com.movie.features.video.component.SourceVerifier;
import com.movie.features.video.dto.Parsed;
import com.movie.features.video.dto.request.PlaybackEvent;
import com.movie.features.video.dto.request.ProviderUpdate;
import com.movie.features.video.dto.request.SourceInput;
import com.movie.features.video.dto.request.SourceUpdate;
import com.movie.features.video.dto.request.Validate;
import com.movie.features.video.dto.response.PlaybackConfig;
import com.movie.features.video.dto.response.PlaybackResponse;
import com.movie.features.video.dto.response.ProviderHealthResponse;
import com.movie.features.video.dto.response.ProviderResponse;
import com.movie.features.video.dto.response.ProviderTestResponse;
import com.movie.features.video.dto.response.SourceResponse;
import com.movie.features.video.dto.response.SourceVerificationResponse;
import com.movie.features.video.dto.response.ValidationResponse;
import com.movie.features.video.mapper.VideoResponseAssembler;
import com.movie.features.video.repository.VideoRepository;
import com.movie.features.video.service.VideoService;
import com.movie.shared.component.VideoUrls;
import com.movie.shared.constant.HttpErrorCode;

import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.List;

/**
 * Provider configuration and per-movie sources for Dailymotion, Rumble and PeerTube. Probing,
 * verification and playback events live in their own components.
 */
@Service
public class VideoServiceImpl implements VideoService {
    private final VideoRepository repository;
    private final VideoResponseAssembler responses;
    private final ProviderHealthMonitor monitor;
    private final SourceVerifier verifier;
    private final PlaybackEvents events;
    private final ApprovedOrigins origins;
    private final int readinessTimeoutMs;
    private final int maxRetries;

    /** Wires data access, helpers and the configured player behaviour. */
    public VideoServiceImpl(
            VideoRepository repository,
            VideoResponseAssembler responses,
            VideoIntegrationProperties properties,
            ProviderHealthMonitor monitor,
            SourceVerifier verifier,
            PlaybackEvents events,
            ApprovedOrigins origins) {
        this.repository = repository;
        this.responses = responses;
        this.monitor = monitor;
        this.verifier = verifier;
        this.events = events;
        this.origins = origins;
        this.readinessTimeoutMs = properties.getPlayback().getReadinessTimeoutMs();
        this.maxRetries = properties.getPlayback().getMaxRetries();
    }

    // ---------- providers ----------

    @Override
    public List<ProviderResponse> providers() {
        return repository.providers().stream().map(responses::provider).toList();
    }

    @Override
    public ProviderResponse getProvider(long id) {
        return responses.provider(repository.provider(id));
    }

    @Override
    public List<ProviderHealthResponse> health() {
        return repository.health().stream().map(responses::health).toList();
    }

    @Transactional
    @Override
    public ProviderResponse updateProvider(long id, ProviderUpdate update) {
        String code = repository.providerCode(id);

        // Validate every provided field before writing anything.
        if (update.getPriority() != null)
            checkPriority(update.getPriority(), HttpErrorCode.VALIDATION_FAILED.name());
        String name = update.getDisplay_name();
        if (name != null && (name.isEmpty() || name.length() > MAX_PROVIDER_NAME)) {
            throw ApiException.badRequest(
                    "Display name must be 1 to %d characters".formatted(MAX_PROVIDER_NAME));
        }
        if (update.getAllowed_origins() != null && !code.equals(PEERTUBE)) {
            throw ApiException.badRequest("Only PeerTube has approved origins");
        }

        return responses.provider(
                repository.updateProvider(
                        id, update, origins.configuration(update.getAllowed_origins())));
    }

    @Override
    public ProviderTestResponse testProvider(long id) {
        var probe = monitor.probe(repository.providerCode(id));
        return new ProviderTestResponse(
                probe.isUp(), probe.getCode(), responses.provider(monitor.recordManual(id, probe)));
    }

    // ---------- source validation and CRUD ----------

    @Override
    public ValidationResponse validate(Validate request) {
        Parsed parsed = VideoUrls.parse(request.getProvider(), request.getUrl(), origins.all());
        var check =
                Boolean.TRUE.equals(request.getCheck())
                        ? verifier.check(parsed)
                        : SourceVerifier.Verification.of(null, null);
        return responses.validation(parsed, check);
    }

    @Override
    public List<SourceResponse> adminSources(long id) {
        return repository.movieSources(id).stream().map(responses::source).toList();
    }

    @Transactional
    @Override
    public SourceResponse addSource(long id, SourceInput input) {
        repository.requireMovie(id);
        Parsed parsed = VideoUrls.parse(input.getProvider(), input.getUrl(), origins.all());
        var provider = repository.findProvider(parsed.getProvider());
        if (repository.sourceExists(id, parsed.getEmbedUrl())) {
            throw ApiException.conflict("This video source is already added to the movie");
        }

        // Priority and name default to the provider's own.
        int priority = input.getPriority() == null ? provider.getPriority() : input.getPriority();
        checkPriority(priority, HttpErrorCode.INVALID_VIDEO_SOURCE.name());
        String name =
                input.getDisplay_name() == null || input.getDisplay_name().isBlank()
                        ? provider.getDisplayName()
                        : input.getDisplay_name();
        if (name.length() > MAX_SOURCE_NAME) {
            throw ApiException.badRequest(
                    HttpErrorCode.INVALID_VIDEO_SOURCE.name(), "Display name is too long");
        }

        return responses.source(
                repository.addSource(
                        id,
                        provider.getProviderId(),
                        parsed,
                        name,
                        priority,
                        input.getEnabled() == null || input.getEnabled()));
    }

    @Transactional
    @Override
    public SourceResponse updateSource(long id, long sourceId, SourceUpdate input) {
        repository.source(id, sourceId);
        if (input.getPriority() != null)
            checkPriority(input.getPriority(), HttpErrorCode.INVALID_VIDEO_SOURCE.name());
        String name = input.getDisplay_name();
        if (name != null && (name.isEmpty() || name.length() > MAX_SOURCE_NAME)) {
            throw ApiException.badRequest(
                    HttpErrorCode.INVALID_VIDEO_SOURCE.name(),
                    "Display name must be 1 to %d characters".formatted(MAX_SOURCE_NAME));
        }
        return responses.source(repository.updateSource(sourceId, input));
    }

    @Override
    public SourceVerificationResponse verifySource(long id, long sourceId) {
        var source = repository.source(id, sourceId);
        Parsed parsed =
                VideoUrls.parse(
                        (String) source.get("provider"),
                        (String) source.get("source_url"),
                        origins.all());
        var check = verifier.check(parsed);
        var updated =
                repository.saveVerification(
                        sourceId, check.getVerified(), check.getDurationSeconds());
        return responses.verification(updated, check);
    }

    @Transactional
    @Override
    public SourceResponse deleteSource(long id, long sourceId) {
        return responses.source(repository.deleteSource(id, sourceId));
    }

    // ---------- public ----------

    @Override
    public PlaybackResponse publicSources(long id) {
        var sources = repository.publicSources(id).stream().map(responses::playbackSource).toList();
        return new PlaybackResponse(new PlaybackConfig(readinessTimeoutMs, maxRetries), sources);
    }

    @Override
    public void playbackEvent(PlaybackEvent event) {
        events.record(event);
    }

    private static void checkPriority(int priority, String code) {
        if (priority < MIN_PRIORITY || priority > MAX_PRIORITY) {
            throw ApiException.badRequest(
                    code,
                    "Priority must be between %d and %d".formatted(MIN_PRIORITY, MAX_PRIORITY));
        }
    }
}
