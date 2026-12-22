package com.movie.features.video.repository;

import com.movie.exception.ApiException;
import com.movie.features.video.dto.request.ProviderUpdate;
import com.movie.features.video.models.VideoProvider;
import com.movie.features.video.specification.VideoProviderSpecification;

import lombok.RequiredArgsConstructor;

import org.springframework.data.domain.Sort;
import org.springframework.stereotype.Repository;

import java.util.List;
import java.util.Map;
import java.util.UUID;

/** Persistence operations for video provider configuration and health. */
@Repository
@RequiredArgsConstructor
public class VideoRepository {
    private final VideoQueries queries;

    public boolean uploadEnabled(String provider) {
        return queries.exists(
                VideoProviderSpecification.enabled()
                        .and(VideoProviderSpecification.byCode(provider)));
    }

    public List<VideoProvider> enabledProviders() {
        return queries.findAll(
                VideoProviderSpecification.enabled(), Sort.by("priority", "id"));
    }

    public List<Map<String, Object>> providers() {
        return queries.providers();
    }

    public Map<String, Object> provider(UUID id) {
        var provider = queries.provider(id);
        if (provider == null) throw missing();
        return provider;
    }

    public String providerCode(UUID id) {
        return (String) provider(id).get("provider_code");
    }

    public VideoProvider findProvider(String code) {
        return queries.findByProviderCode(code).orElseThrow(VideoRepository::missing);
    }

    public List<Map<String, Object>> health() {
        return queries.health();
    }

    public Map<String, Object> updateProvider(
            UUID id, ProviderUpdate update, String configuration) {
        queries.updateProvider(
                id,
                update.getStatus() == null ? null : update.getStatus().name(),
                update.getPriority(),
                update.getDisplay_name(),
                update.getManual_upload_enabled(),
                configuration);
        return provider(id);
    }

    private static ApiException missing() {
        return ApiException.notFound("Record not found");
    }
}
