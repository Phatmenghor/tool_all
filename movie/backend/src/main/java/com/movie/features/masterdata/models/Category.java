package com.movie.features.masterdata.models;

import com.movie.shared.domain.BaseUUIDEntity;
import com.movie.shared.enums.EntityStatus;

import jakarta.persistence.AttributeOverride;
import jakarta.persistence.Column;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;

import jakarta.persistence.Entity;
import jakarta.persistence.Table;

import org.hibernate.annotations.Generated;

import lombok.Getter;
import lombok.Setter;

/** Movie category (genre) with an optional image. */
@Getter
@Setter
@Entity
@Table(name = "categories")
@AttributeOverride(
        name = "id",
        column = @Column(name = "public_id", nullable = false, updatable = false))
public class Category extends BaseUUIDEntity implements NamedCatalogEntry {
    @Generated
    @Column(name = "id", nullable = false, insertable = false, updatable = false)
    private Long catalogId;

    private String name;
    private String nameKm;
    private String description;
    private int sortOrder;

    @Enumerated(EnumType.STRING)
    @Column(name = "status", nullable = false, length = 20)
    private EntityStatus status = EntityStatus.ACTIVE;

    private String imageUrl;
}
