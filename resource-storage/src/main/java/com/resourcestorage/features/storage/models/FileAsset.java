package com.resourcestorage.features.storage.models;

import com.resourcestorage.shared.domain.BaseUUIDEntity;
import com.resourcestorage.shared.enums.ImageSize;

import jakarta.persistence.Column;
import jakarta.persistence.Convert;
import jakarta.persistence.Entity;
import jakarta.persistence.Table;

import lombok.Getter;
import lombok.Setter;

import org.hibernate.annotations.DynamicUpdate;

import java.util.LinkedHashMap;
import java.util.Map;
import java.util.Optional;

@Getter
@Setter
@Entity
@DynamicUpdate
@Table(name = "file_assets")
public class FileAsset extends BaseUUIDEntity {

    private String project;
    private String filename;
    private String path;

    /** Size in bytes of the main image (the one served by default). */
    @Column(name = "decoded_bytes")
    private long bytes;

    /**
     * Every stored size as JSON, keyed by short size name: {"sm": {...}, "md": {...}, "o": {...}}. A single-size upload has one entry; a batch upload has all three.
     */
    @Convert(converter = FileVariantsConverter.class)
    @Column(name = "variants", columnDefinition = "text", nullable = false)
    private Map<String, FileVariant> variants = new LinkedHashMap<>();

    public Optional<FileVariant> variant(ImageSize size) {
        return Optional.ofNullable(variants.get(size.code()));
    }

    /** The default image: medium, or small when that is the only size. */
    public ImageSize mainSize() {
        return variants.containsKey(ImageSize.MEDIUM.code()) ? ImageSize.MEDIUM : ImageSize.SMALL;
    }
}
