package com.resourcestorage.features.storage.models;

import com.resourcestorage.shared.domain.BaseUUIDEntity;
import com.resourcestorage.shared.domain.StringTrimEntityListener.PreserveWhitespace;

import jakarta.persistence.AttributeOverride;
import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Table;

import lombok.Getter;
import lombok.Setter;

/** Base64 text of an image, only used when images are stored in the database. */
@Getter
@Setter
@Entity
@Table(name = "media_asset_data")
@AttributeOverride(
        name = "id",
        column = @Column(name = "asset_id", nullable = false, updatable = false))
public class MediaAssetData extends BaseUUIDEntity {

    /** Main image (medium, or small when it is the only size). */
    @PreserveWhitespace
    @Column(name = "base64_data", columnDefinition = "text")
    private String base64Data;

    @PreserveWhitespace
    @Column(name = "small_base64_data", columnDefinition = "text")
    private String smallBase64Data;

    @PreserveWhitespace
    @Column(name = "original_base64_data", columnDefinition = "text")
    private String originalBase64Data;
}
