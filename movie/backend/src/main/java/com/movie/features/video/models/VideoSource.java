package com.movie.features.video.models;

import com.movie.features.masterdata.models.Movie;
import com.movie.shared.domain.BaseUUIDEntity;

import jakarta.persistence.AttributeOverride;
import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.FetchType;
import jakarta.persistence.JoinColumn;
import jakarta.persistence.ManyToOne;
import jakarta.persistence.Table;

import lombok.Getter;
import lombok.Setter;

import org.hibernate.annotations.Generated;

import java.time.Instant;

/** A provider video linked to one movie. Its numeric id remains the API identifier. */
@Getter
@Setter
@Entity
@Table(name = "movie_video_sources")
@AttributeOverride(
        name = "id",
        column = @Column(name = "public_id", nullable = false, updatable = false))
public class VideoSource extends BaseUUIDEntity {
    public enum Status {
        UNVERIFIED,
        ACTIVE,
        BROKEN
    }

    @Generated
    @Column(name = "id", nullable = false, insertable = false, updatable = false)
    private Long sourceId;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "movie_id", referencedColumnName = "id", nullable = false, updatable = false)
    private Movie movie;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(
            name = "provider_id",
            referencedColumnName = "id",
            nullable = false,
            updatable = false)
    private VideoProvider provider;

    @Column(nullable = false, length = 100)
    private String externalVideoId;

    @Column(nullable = false, columnDefinition = "text")
    private String sourceUrl;

    @Column(nullable = false, columnDefinition = "text")
    private String embedUrl;

    @Column(nullable = false, length = 80)
    private String displayName;

    @Column(nullable = false)
    private int priority;

    @Column(nullable = false)
    private boolean enabled = true;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 12)
    private Status status = Status.UNVERIFIED;

    private Integer durationSeconds;
    private Instant lastCheckedAt;
    private Instant lastSuccessAt;

    @Column(length = 255)
    private String imageUrl;
}
