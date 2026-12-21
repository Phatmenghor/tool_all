package com.movie.features.middleware.media.model;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Table;

import lombok.AccessLevel;
import lombok.Getter;
import lombok.NoArgsConstructor;

import org.hibernate.annotations.JdbcTypeCode;
import org.hibernate.type.SqlTypes;

import java.time.Instant;
import java.util.LinkedHashMap;
import java.util.Map;
import java.util.Objects;
import java.util.UUID;

/** One Resource Storage asset, with its upload details and deletion state. */
@Entity
@Table(name = "movie_media_assets")
@Getter
@NoArgsConstructor(access = AccessLevel.PROTECTED)
public class MediaAsset {
    @Id
    @Column(name = "asset_id", nullable = false, updatable = false)
    private UUID id;

    @Column(name = "uploader_id")
    private Long uploaderId;

    private boolean managed;
    private boolean pending;
    private boolean deleted;

    @Column(name = "attempted_at")
    private Instant attemptedAt;

    @Column(name = "deleted_at")
    private Instant deletedAt;

    @Column(name = "uploaded_at")
    private Instant uploadedAt;

    @Column(name = "original_filename", columnDefinition = "text")
    private String originalFilename;

    @Column(name = "content_type", columnDefinition = "text")
    private String contentType;

    @Column(name = "source_bytes")
    private Long sourceBytes;

    @JdbcTypeCode(SqlTypes.JSON)
    @Column(columnDefinition = "jsonb", nullable = false)
    private Map<String, String> urls = new LinkedHashMap<>();

    public MediaAsset(UUID id) {
        this.id = id;
    }

    public void recordUpload(
            Long firstUploader,
            String filename,
            String type,
            long size,
            Map<String, String> links,
            Instant now) {
        if (uploadedAt == null) {
            if (!managed && uploaderId == null) uploaderId = firstUploader;
            originalFilename = filename;
            contentType = type;
            sourceBytes = size;
            uploadedAt = now;
        }
        managed = true;
        var merged = new LinkedHashMap<>(urls);
        merged.putAll(links);
        urls = merged;
    }

    public boolean ownedBy(long userId) {
        return managed && !deleted && Objects.equals(uploaderId, userId);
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
