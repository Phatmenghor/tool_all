package com.resourcestorage.features.storage.models;

import com.resourcestorage.shared.domain.BaseUUIDEntity;
import com.resourcestorage.shared.enums.ImageSize;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Table;

import lombok.Getter;
import lombok.Setter;

import org.hibernate.annotations.DynamicUpdate;
import org.hibernate.annotations.JdbcTypeCode;
import org.hibernate.type.SqlTypes;

import java.util.LinkedHashMap;
import java.util.Map;
import java.util.Optional;

@Getter
@Setter
@Entity
@DynamicUpdate
@Table(name = "media_assets")
public class MediaAsset extends BaseUUIDEntity {

    private String project;
    private String filename;
    private String path;

    /** Size in bytes of the main image (the one served by default). */
    @Column(name = "decoded_bytes")
    private long bytes;

    /**
     * Every stored size as JSON, keyed by size name: {"small": {...}, "medium": {...}, "original":
     * {...}}. A single-size upload has one entry; a batch upload has all three.
     */
    @JdbcTypeCode(SqlTypes.JSON)
    @Column(name = "variants", columnDefinition = "jsonb", nullable = false)
    private Map<String, MediaVariant> variants = new LinkedHashMap<>();

    public Optional<MediaVariant> variant(ImageSize size) {
        return Optional.ofNullable(variants.get(size.queryValue()));
    }

    /** The default image: medium, or small when that is the only size. */
    public ImageSize mainSize() {
        return variants.containsKey(ImageSize.MEDIUM.queryValue()) ? ImageSize.MEDIUM : ImageSize.SMALL;
    }
}
