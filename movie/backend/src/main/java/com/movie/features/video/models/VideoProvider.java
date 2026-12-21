package com.movie.features.video.models;

import com.movie.shared.domain.BaseUUIDEntity;
import com.movie.shared.enums.EntityStatus;

import jakarta.persistence.AttributeOverride;
import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.Table;

import lombok.Getter;
import lombok.Setter;

import org.hibernate.annotations.Generated;

/**
 * One external video host (Dailymotion, Rumble, PeerTube); {@code status} switches it on or off.
 */
@Getter
@Setter
@Entity
@Table(name = "video_providers")
@AttributeOverride(
        name = "id",
        column = @Column(name = "public_id", nullable = false, updatable = false))
public class VideoProvider extends BaseUUIDEntity {
    @Enumerated(EnumType.STRING)
    @Column(name = "status", nullable = false, length = 20)
    private EntityStatus status = EntityStatus.ACTIVE;

    @Generated
    @Column(name = "id", nullable = false, insertable = false, updatable = false)
    private Long providerId;

    private String providerCode;
    private String displayName;
    private int priority;
}
