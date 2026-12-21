package com.movie.features.video.repository;

import com.movie.features.video.models.VideoProvider;

import org.springframework.data.jpa.repository.JpaSpecificationExecutor;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.Repository;
import org.springframework.transaction.annotation.Transactional;

import java.time.Instant;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;

public interface VideoQueries
        extends Repository<VideoProvider, UUID>, JpaSpecificationExecutor<VideoProvider> {
    String PROVIDERS =
            """
            SELECT p.id, p.provider_code, p.display_name, p.status, p.priority, CAST(p.configuration AS text) AS configuration,
            p.manual_upload_enabled, p.connection_status, p.last_verified_at,
            COALESCE(h.health_status,'UNKNOWN') AS health_status, COALESCE(h.failure_count,0) AS failure_count,
            h.last_error_code, h.last_checked_at
            FROM video_providers p LEFT JOIN video_provider_health h ON h.provider_id=p.id\
            """;

    Optional<VideoProvider> findByProviderCode(String code);

    @Query(value = PROVIDERS + " ORDER BY p.priority, p.id", nativeQuery = true)
    List<Map<String, Object>> providers();

    @Query(value = PROVIDERS + " WHERE p.id=:id", nativeQuery = true)
    Map<String, Object> provider(long id);

    @Query(
            value =
                    """
                    SELECT s.id, p.provider_code AS provider, s.display_name, s.embed_url, s.external_video_id, s.priority, s.duration_seconds, s.image_url,
                    COALESCE(h.health_status,'UNKNOWN') AS health
                    FROM movie_video_sources s JOIN video_providers p ON p.id=s.provider_id
                    LEFT JOIN video_provider_health h ON h.provider_id=p.id
                    WHERE s.movie_id=:id AND s.enabled AND p.status='ACTIVE' AND s.status<>'BROKEN'
                    ORDER BY (COALESCE(h.health_status,'UNKNOWN')='DOWN'), s.priority, p.priority, s.id
                    """,
            nativeQuery = true)
    List<Map<String, Object>> publicSources(long id);

    @Query(
            value =
                    """
                    SELECT COALESCE((SELECT string_agg(o, ',') FROM video_providers p,
                    jsonb_array_elements_text(p.configuration->'allowed_origins') o WHERE p.provider_code='PEERTUBE'),'')
                    """,
            nativeQuery = true)
    String approvedOrigins();

    @Query(
            value =
                    """
                    SELECT p.id AS provider_id, p.provider_code, p.status, COALESCE(h.health_status,'UNKNOWN') AS health_status,
                    COALESCE(h.failure_count,0) AS failure_count, h.last_error_code, h.last_checked_at,
                    (SELECT count(*) FROM movie_video_sources s WHERE s.provider_id=p.id) AS sources,
                    (SELECT count(*) FROM movie_video_sources s WHERE s.provider_id=p.id AND s.status='BROKEN') AS broken_sources
                    FROM video_providers p LEFT JOIN video_provider_health h ON h.provider_id=p.id ORDER BY p.priority, p.id
                    """,
            nativeQuery = true)
    List<Map<String, Object>> health();

    @Transactional
    @Modifying
    @Query(
            value =
                    """
                    UPDATE video_providers SET status=COALESCE(:status,status), priority=COALESCE(:priority,priority),
                    display_name=COALESCE(:name,display_name), manual_upload_enabled=COALESCE(:manual,manual_upload_enabled),
                    configuration=COALESCE(CAST(:configuration AS jsonb),configuration), updated_at=now(), version=version+1 WHERE id=:id
                    """,
            nativeQuery = true)
    void updateProvider(
            long id,
            String status,
            Integer priority,
            String name,
            Boolean manual,
            String configuration);

    @Transactional
    @Modifying
    @Query(
            value =
                    "UPDATE video_providers SET connection_status=:status, last_verified_at=now()"
                            + " WHERE id=:id",
            nativeQuery = true)
    void updateConnection(long id, String status);

    @Transactional
    @Modifying
    @Query(
            value =
                    """
                    INSERT INTO video_provider_health(provider_id,health_status,failure_count,last_error_code,last_checked_at,updated_at)
                    VALUES (:id,CASE WHEN :outcome='FAILED' THEN
                        CASE WHEN :threshold=1 THEN 'DOWN' ELSE 'DEGRADED' END
                        ELSE :outcome END, CASE WHEN :outcome='FAILED' THEN 1 ELSE 0 END,
                        :reason,now(),now()) ON CONFLICT(provider_id)
                    DO UPDATE SET health_status=CASE WHEN :outcome='FAILED' THEN
                        CASE WHEN video_provider_health.failure_count >= :threshold - 1
                            THEN 'DOWN' ELSE 'DEGRADED' END
                        ELSE :outcome END,
                    failure_count=CASE WHEN :outcome='FAILED' THEN
                        LEAST(CAST(video_provider_health.failure_count AS bigint) + 1, 2147483647)
                        ELSE 0 END,
                    last_error_code=EXCLUDED.last_error_code, last_checked_at=now(), updated_at=now()
                    """,
            nativeQuery = true)
    void saveHealth(long id, String outcome, int threshold, String reason);

    @Transactional
    @Modifying
    @Query(
            value =
                    """
                    INSERT INTO video_playback_events(movie_id,source_id,event_type,error_code)
                    SELECT m.id, s.id, :event, :error FROM movies m LEFT JOIN movie_video_sources s
                    ON s.id=:source AND s.movie_id=m.id WHERE m.id=:movie AND NOT m.is_deleted
                    """,
            nativeQuery = true)
    int storePlayback(long movie, Long source, String event, String error);

    @Transactional
    @Modifying
    @Query(
            value = "DELETE FROM video_playback_events WHERE created_at < :cutoff",
            nativeQuery = true)
    void prunePlaybackEvents(Instant cutoff);
}
