package com.movie.features.video.service;

import com.movie.features.video.dto.request.ProviderUpdate;
import com.movie.features.video.dto.response.ProviderHealthResponse;
import com.movie.features.video.dto.response.ProviderResponse;
import com.movie.features.video.dto.response.ProviderTestResponse;

import java.util.List;

public interface VideoProviderService {
    List<ProviderResponse> providers();

    ProviderResponse getProvider(long id);

    List<ProviderHealthResponse> health();

    ProviderResponse updateProvider(long id, ProviderUpdate update);

    ProviderTestResponse testProvider(long id);
}
