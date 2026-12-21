package com.movie.features.video.repository;

import com.movie.features.video.models.VideoSource;

import jakarta.persistence.LockModeType;

import org.springframework.data.jpa.repository.EntityGraph;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.transaction.annotation.Transactional;

import java.time.Instant;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

/** Reads and edits movie sources using their existing numeric route identifiers. */
public interface VideoSourceRepository extends JpaRepository<VideoSource, UUID> {
    @EntityGraph(attributePaths = {"movie", "provider"})
    @Query(
            """
            select source from VideoSource source
            where source.movie.movieId = :movieId and source.movie.isDeleted = false
            order by source.priority, source.sourceId
            """)
    List<VideoSource> findForMovie(long movieId);

    @EntityGraph(attributePaths = {"movie", "provider"})
    @Query(
            """
            select source from VideoSource source
            where source.movie.movieId = :movieId and source.movie.isDeleted = false
            and source.sourceId = :sourceId
            """)
    Optional<VideoSource> findForMovie(long movieId, long sourceId);

    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query(
            """
            select source from VideoSource source
            where source.movie.movieId = :movieId and source.movie.isDeleted = false
            and source.sourceId = :sourceId
            """)
    Optional<VideoSource> lockForMovie(long movieId, long sourceId);

    boolean existsByMovieMovieIdAndEmbedUrl(long movieId, String embedUrl);

    /** Stores the probe result after the network call, without overwriting concurrent edits. */
    @Transactional
    @Modifying(clearAutomatically = true)
    @Query(
            """
            update VideoSource source set source.lastCheckedAt = :checkedAt,
                source.status = coalesce(:status, source.status),
                source.durationSeconds = coalesce(:duration, source.durationSeconds),
                source.version = source.version + 1
            where source.id = :id
            """)
    int saveVerification(UUID id, VideoSource.Status status, Integer duration, Instant checkedAt);
}
