package com.resourcestorage.features.storage.models;

import com.resourcestorage.shared.domain.BaseUUIDEntity;
import com.resourcestorage.shared.domain.StringTrimEntityListener.PreserveWhitespace;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Table;

import lombok.Getter;
import lombok.Setter;

import java.util.UUID;

/** Base64 text of one size of an image. Database storage only: one row per image size. */
@Getter
@Setter
@Entity
@Table(name = "file_asset_base64")
public class FileAssetBase64 extends BaseUUIDEntity {

    @Column(name = "asset_id", nullable = false, updatable = false)
    private UUID assetId;

    /** Size code: sm, md or o. */
    @Column(name = "size_code", nullable = false, updatable = false)
    private String sizeCode;

    @PreserveWhitespace
    @Column(name = "base64", columnDefinition = "text", nullable = false)
    private String base64;
}
