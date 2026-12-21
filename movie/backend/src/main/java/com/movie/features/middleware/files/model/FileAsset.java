package com.movie.features.middleware.files.model;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Table;

import lombok.AccessLevel;
import lombok.Getter;
import lombok.NoArgsConstructor;

import java.time.Instant;
import java.util.UUID;

/** One Resource Storage asset, tracked for reference cleanup and deletion. */
@Entity
@Table(name = "movie_media_assets")
@Getter
@NoArgsConstructor(access = AccessLevel.PROTECTED)
public class FileAsset {
    @Id
    @Column(name = "asset_id", nullable = false, updatable = false)
    private UUID id;

    private boolean pending;
    private boolean deleted;

    @Column(name = "attempted_at")
    private Instant attemptedAt;

    @Column(name = "deleted_at")
    private Instant deletedAt;

    public FileAsset(UUID id) {
        this.id = id;
    }

    public void retain() {
        pending = false;
    }

    public void markDeleted(Instant now) {
        pending = false;
        deleted = true;
        deletedAt = now;
    }

    public void recordCleanupAttempt(Instant now) {
        attemptedAt = now;
    }
}
