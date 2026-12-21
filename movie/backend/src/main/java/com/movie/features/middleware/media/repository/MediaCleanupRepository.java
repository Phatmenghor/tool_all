package com.movie.features.middleware.media.repository;

import lombok.RequiredArgsConstructor;

import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Repository;

import java.util.Optional;
import java.util.UUID;

/** Stores image lifecycle state and checks the category and profile references. */
@Repository
@RequiredArgsConstructor
public class MediaCleanupRepository {
    private final JdbcTemplate jdbc;

    public void lock(UUID id) {
        // All reference assignments and deletions for an asset take the same lock.
        jdbc.query(
                "SELECT pg_advisory_xact_lock(hashtextextended(?, 0))",
                (org.springframework.jdbc.core.ResultSetExtractor<Void>) rows -> null,
                "movie-image:" + id);
    }

    public void register(UUID id, long uploaderId) {
        jdbc.update(
                """
                INSERT INTO movie_image_cleanup(asset_id, uploader_id, managed) VALUES (?, ?, TRUE)
                ON CONFLICT (asset_id) DO UPDATE SET managed = TRUE
                """,
                id,
                uploaderId);
    }

    public boolean ownedBy(UUID id, long uploaderId) {
        return Boolean.TRUE.equals(
                jdbc.queryForObject(
                        "SELECT EXISTS (SELECT 1 FROM movie_image_cleanup WHERE asset_id = ? AND"
                                + " uploader_id = ? AND managed AND NOT deleted)",
                        Boolean.class,
                        id,
                        uploaderId));
    }

    public void enqueue(UUID id) {
        jdbc.update(
                """
                INSERT INTO movie_image_cleanup(asset_id, pending) VALUES (?, TRUE)
                ON CONFLICT (asset_id) DO UPDATE SET pending = NOT movie_image_cleanup.deleted
                """,
                id);
    }

    public Optional<UUID> next() {
        return jdbc
                .queryForList(
                        """
                        SELECT asset_id FROM movie_image_cleanup WHERE pending
                        ORDER BY attempted_at NULLS FIRST, asset_id LIMIT 1
                        """,
                        UUID.class)
                .stream()
                .findFirst();
    }

    public boolean pending(UUID id) {
        return flag(id, "pending");
    }

    public boolean managed(UUID id) {
        return flag(id, "managed");
    }

    public boolean deleted(UUID id) {
        return flag(id, "deleted");
    }

    public void attempted(UUID id) {
        jdbc.update("UPDATE movie_image_cleanup SET attempted_at = now() WHERE asset_id = ?", id);
    }

    public void complete(UUID id, boolean deleted) {
        jdbc.update(
                """
                UPDATE movie_image_cleanup SET pending = FALSE, deleted = ? WHERE asset_id = ?
                """,
                deleted,
                id);
    }

    public boolean referenced(UUID id) {
        String suffix = "%/" + id;
        return Boolean.TRUE.equals(
                jdbc.queryForObject(
                        """
                        SELECT EXISTS (
                            SELECT 1 FROM categories WHERE NOT is_deleted AND lower(image_url) LIKE ?
                            UNION ALL
                            SELECT 1 FROM users WHERE NOT is_deleted AND (
                                lower(avatar_url) LIKE ? OR lower(cover_url) LIKE ?)
                        )
                        """,
                        Boolean.class,
                        suffix,
                        suffix,
                        suffix));
    }

    private boolean flag(UUID id, String flag) {
        return jdbc
                .queryForList(
                        "SELECT " + flag + " FROM movie_image_cleanup WHERE asset_id = ?",
                        Boolean.class,
                        id)
                .stream()
                .findFirst()
                .orElse(false);
    }
}
