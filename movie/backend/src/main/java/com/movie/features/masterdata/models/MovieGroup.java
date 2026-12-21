package com.movie.features.masterdata.models;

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

/** Curated row on the home page, for example Featured or Trending. */
@Getter
@Setter
@Entity
@Table(name = "movie_groups")
@AttributeOverride(
        name = "id",
        column = @Column(name = "public_id", nullable = false, updatable = false))
public class MovieGroup extends BaseUUIDEntity {
    @Generated
    @Column(name = "id", nullable = false, insertable = false, updatable = false)
    private Long movieGroupId;

    private String name;
    private String nameKm;
    private String description;
    private int sortOrder;

    @Enumerated(EnumType.STRING)
    @Column(name = "status", nullable = false, length = 20)
    private EntityStatus status = EntityStatus.ACTIVE;
}
