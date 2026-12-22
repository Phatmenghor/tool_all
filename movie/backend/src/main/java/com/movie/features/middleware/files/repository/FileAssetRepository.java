package com.movie.features.middleware.files.repository;

import com.movie.features.middleware.files.model.FileAsset;

import jakarta.persistence.LockModeType;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;

import java.util.Optional;
import java.util.UUID;

/** Stores cleanup state and serializes reference changes with a row lock. */
public interface FileAssetRepository extends JpaRepository<FileAsset, UUID> {
    @Modifying
    @Query(
            value =
                    """
                    INSERT INTO movie_media_assets(asset_id) VALUES (:id)
                    ON CONFLICT (asset_id) DO NOTHING
                    """,
            nativeQuery = true)
    int insertIfMissing(UUID id);

    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("select asset from FileAsset asset where asset.id = :id")
    Optional<FileAsset> findForUpdate(UUID id);

    /** Locks a known or legacy asset until the surrounding reference update commits. */
    default FileAsset lockReference(UUID id) {
        var existing = findForUpdate(id);
        if (existing.isPresent()) return existing.get();
        insertIfMissing(id);
        return findForUpdate(id).orElseThrow();
    }

    @Modifying
    @Query(
            value =
                    """
                    INSERT INTO movie_media_assets(asset_id, pending) VALUES (:id, TRUE)
                    ON CONFLICT (asset_id) DO UPDATE SET pending = NOT movie_media_assets.is_deleted
                    """,
            nativeQuery = true)
    void queueCleanup(UUID id);

    @Query(
            value =
                    """
                    SELECT * FROM movie_media_assets
                    WHERE pending AND NOT is_deleted
                    ORDER BY attempted_at NULLS FIRST, asset_id
                    LIMIT 1 FOR UPDATE SKIP LOCKED
                    """,
            nativeQuery = true)
    Optional<FileAsset> findPendingForUpdate();

    @Query(
            value =
                    """
                    SELECT EXISTS (
                        SELECT 1 FROM categories WHERE NOT is_deleted AND lower(image_url) LIKE concat('%/', CAST(:id AS text))
                        UNION ALL
                        SELECT 1 FROM users WHERE NOT is_deleted AND (
                            lower(avatar_url) LIKE concat('%/', CAST(:id AS text)) OR lower(cover_url) LIKE concat('%/', CAST(:id AS text)))
                        UNION ALL
                        SELECT 1 FROM movies WHERE NOT is_deleted AND lower(thumbnail_url) LIKE concat('%/', CAST(:id AS text))
                    )
                    """,
            nativeQuery = true)
    boolean hasReference(UUID id);
}
