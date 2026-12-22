package com.movie.features.video.service.impl;

import static com.movie.features.video.component.VideoPriority.checkPriority;
import static com.movie.shared.constant.VideoConstants.*;

import com.movie.exception.ApiException;
import com.movie.features.video.component.ApprovedOrigins;
import com.movie.features.video.component.ProviderHealthMonitor;
import com.movie.features.video.dto.request.ProviderUpdate;
import com.movie.features.video.dto.response.ProviderHealthResponse;
import com.movie.features.video.dto.response.ProviderResponse;
import com.movie.features.video.dto.response.ProviderTestResponse;
import com.movie.features.video.mapper.VideoResponseAssembler;
import com.movie.features.video.repository.VideoRepository;
import com.movie.features.video.service.VideoProviderService;
import com.movie.shared.constant.HttpErrorCode;

import lombok.RequiredArgsConstructor;

import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.List;
import java.util.UUID;

@Service
@RequiredArgsConstructor
public class VideoProviderServiceImpl implements VideoProviderService {
    private final VideoRepository repository;
    private final VideoResponseAssembler responses;
    private final ProviderHealthMonitor monitor;
    private final ApprovedOrigins origins;

    @Override
    public List<ProviderResponse> providers() {
        return repository.providers().stream().map(responses::provider).toList();
    }

    @Override
    public ProviderResponse getProvider(UUID id) {
        return responses.provider(repository.provider(id));
    }

    @Override
    public List<ProviderHealthResponse> health() {
        return repository.health().stream().map(responses::health).toList();
    }

    @Transactional
    @Override
    public ProviderResponse updateProvider(UUID id, ProviderUpdate update) {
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
    public ProviderTestResponse testProvider(UUID id) {
        var probe = monitor.probe(repository.providerCode(id));
        return new ProviderTestResponse(
                probe.isUp(), probe.getCode(), responses.provider(monitor.recordManual(id, probe)));
    }
}
