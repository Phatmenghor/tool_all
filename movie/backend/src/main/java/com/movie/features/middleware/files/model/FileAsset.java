package com.movie.features.middleware.files.model;

import com.movie.shared.domain.BaseUUIDEntity;

import jakarta.persistence.AttributeOverride;
import jakarta.persistence.Column;
import jakarta.persistence.Entity;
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
@AttributeOverride(
        name = "id",
        column = @Column(name = "asset_id", nullable = false, updatable = false))
public class FileAsset extends BaseUUIDEntity {
    private boolean pending;

    @Column(name = "attempted_at")
    private Instant attemptedAt;

    public FileAsset(UUID id) {
        setId(id);
    }

    public void retain() {
        pending = false;
    }

    public void markDeleted() {
        pending = false;
        softDelete();
    }

    public void recordCleanupAttempt(Instant now) {
        attemptedAt = now;
    }
}
