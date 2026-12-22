package com.movie.features.masterdata.models;

import com.movie.shared.domain.BaseUUIDEntity;
import com.movie.shared.enums.EntityStatus;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.Table;

import lombok.Getter;
import lombok.Setter;

/** Movie category (genre) with an optional image. */
@Getter
@Setter
@Entity
@Table(name = "categories")
public class Category extends BaseUUIDEntity {
    private String name;
    private String nameKm;
    private String description;
    private int sortOrder;

    @Enumerated(EnumType.STRING)
    @Column(name = "status", nullable = false, length = 20)
    private EntityStatus status = EntityStatus.ACTIVE;

    private String imageUrl;
}
