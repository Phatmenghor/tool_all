package com.movie.features.video.repository;

import com.movie.exception.ApiException;
import com.movie.features.masterdata.repository.MovieRepository;
import com.movie.features.middleware.providers.dto.Parsed;
import com.movie.features.video.dto.request.ProviderUpdate;
import com.movie.features.video.dto.request.SourceUpdate;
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
        return record(queries.provider(id));
    }

    public String providerCode(long id) {
        return (String) provider(id).get("provider_code");
    }

    public VideoProvider findProvider(String code) {
        return queries.findByProviderCode(code).orElseThrow(VideoRepository::missing);
    }

    public List<Map<String, Object>> movieSources(long id) {
        requireMovie(id);
        return queries.movieSources(id);
    }

    public Map<String, Object> source(long id) {
        return record(queries.source(id));
    }

    public Map<String, Object> source(long movie, long id) {
        return record(queries.movieSource(movie, id), HttpErrorCode.MOVIE_NOT_FOUND.name());
    }

    public void requireMovie(long id) {
        if (!movieExists(id))
            throw ApiException.notFound(HttpErrorCode.MOVIE_NOT_FOUND.name(), "Record not found");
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

    public boolean sourceExists(long movieId, String embedUrl) {
        return queries.sourceExists(movieId, embedUrl);
    }

    public Map<String, Object> addSource(
            long movieId,
            long providerId,
            Parsed parsed,
            String name,
            int priority,
            boolean enabled) {
        long id =
                queries.createSource(
                        movieId,
                        providerId,
                        parsed.getExternalId(),
                        parsed.getSourceUrl(),
                        parsed.getEmbedUrl(),
                        name,
                        priority,
                        enabled);
        return source(id);
    }

    public Map<String, Object> updateSource(long id, SourceUpdate update) {
        queries.updateSource(
                id, update.getDisplay_name(), update.getPriority(), update.getEnabled());
        return source(id);
    }

    public Map<String, Object> lockMovieSource(long movieId, long id) {
        return record(queries.lockMovieSource(movieId, id), HttpErrorCode.MOVIE_NOT_FOUND.name());
    }

    public Map<String, Object> updateArtwork(long id, String imageUrl) {
        queries.updateArtwork(id, imageUrl);
        return source(id);
    }

    public Map<String, Object> saveVerification(long id, Boolean verified, Integer duration) {
        queries.verifySource(id, String.valueOf(verified), duration);
        return source(id);
    }

    public Map<String, Object> deleteSource(long movieId, long id) {
        return record(queries.deleteSource(id, movieId), HttpErrorCode.MOVIE_NOT_FOUND.name());
    }

    public int storePlayback(long movieId, Long sourceId, String eventType, String errorCode) {
        return queries.storePlayback(movieId, sourceId, eventType, errorCode);
    }

    public void prunePlaybackEvents(Instant cutoff) {
        queries.prunePlaybackEvents(cutoff);
    }

    private static Map<String, Object> record(Map<String, Object> value) {
        return record(value, HttpErrorCode.NOT_FOUND.name());
    }

    private static Map<String, Object> record(Map<String, Object> value, String code) {
        if (value == null) throw ApiException.notFound(code, "Record not found");
        return value;
    }

    private static ApiException missing() {
        return ApiException.notFound("Record not found");
    }
}
