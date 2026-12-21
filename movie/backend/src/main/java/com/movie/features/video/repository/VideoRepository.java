package com.movie.features.video.repository;

import com.movie.exception.ApiException;
import com.movie.features.masterdata.models.Movie;
import com.movie.features.masterdata.repository.MovieRepository;
import com.movie.features.video.dto.request.ProviderUpdate;
import com.movie.features.video.models.VideoProvider;
import com.movie.features.video.specification.VideoProviderSpecification;
import com.movie.shared.constant.HttpErrorCode;

import lombok.RequiredArgsConstructor;

import org.springframework.data.domain.Sort;
import org.springframework.stereotype.Repository;

import java.time.Instant;
import java.util.List;
import java.util.Map;

/** Persistence operations for provider configuration and movie sources. */
@Repository
@RequiredArgsConstructor
public class VideoRepository {
    private final VideoQueries queries;
    private final MovieRepository movies;

    public boolean uploadEnabled(String provider) {
        return queries.exists(
                VideoProviderSpecification.enabled()
                        .and(VideoProviderSpecification.byCode(provider)));
    }

    public List<VideoProvider> enabledProviders() {
        return queries.findAll(VideoProviderSpecification.enabled(), Sort.by("providerId"));
    }

    public boolean movieExists(long id) {
        return movies.existsByMovieIdAndIsDeletedFalse(id);
    }

    public List<Map<String, Object>> providers() {
        return queries.providers();
    }

    public Map<String, Object> provider(long id) {
        var provider = queries.provider(id);
        if (provider == null) throw missing();
        return provider;
    }

    public String providerCode(long id) {
        return (String) provider(id).get("provider_code");
    }

    public VideoProvider findProvider(String code) {
        return queries.findByProviderCode(code).orElseThrow(VideoRepository::missing);
    }

    public Movie movie(long id) {
        return movies.findByMovieIdAndIsDeletedFalse(id).orElseThrow(VideoRepository::missingMovie);
    }

    public void requireMovie(long id) {
        if (!movieExists(id)) throw missingMovie();
    }

    public List<Map<String, Object>> publicSources(long id) {
        requireMovie(id);
        return queries.publicSources(id);
    }

    public List<Map<String, Object>> health() {
        return queries.health();
    }

    public Map<String, Object> updateProvider(
            long id, ProviderUpdate update, String configuration) {
        queries.updateProvider(
                id,
                update.getStatus() == null ? null : update.getStatus().name(),
                update.getPriority(),
                update.getDisplay_name(),
                update.getManual_upload_enabled(),
                configuration);
        return provider(id);
    }

    public int storePlayback(long movieId, Long sourceId, String eventType, String errorCode) {
        return queries.storePlayback(movieId, sourceId, eventType, errorCode);
    }

    public void prunePlaybackEvents(Instant cutoff) {
        queries.prunePlaybackEvents(cutoff);
    }

    private static ApiException missingMovie() {
        return ApiException.notFound(HttpErrorCode.MOVIE_NOT_FOUND.name(), "Record not found");
    }

    private static ApiException missing() {
        return ApiException.notFound("Record not found");
    }
}
