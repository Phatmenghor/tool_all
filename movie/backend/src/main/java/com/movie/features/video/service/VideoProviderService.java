package com.movie.features.video.service;

import com.movie.features.video.dto.request.ProviderUpdate;
import com.movie.features.video.dto.response.ProviderHealthResponse;
import com.movie.features.video.dto.response.ProviderResponse;
import com.movie.features.video.dto.response.ProviderTestResponse;

import java.util.List;
import java.util.UUID;

public interface VideoProviderService {
    List<ProviderResponse> providers();

    ProviderResponse getProvider(UUID id);

    List<ProviderHealthResponse> health();

    ProviderResponse updateProvider(UUID id, ProviderUpdate update);

    ProviderTestResponse testProvider(UUID id);
}
