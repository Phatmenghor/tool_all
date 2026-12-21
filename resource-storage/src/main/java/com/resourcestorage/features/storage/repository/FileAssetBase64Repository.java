package com.resourcestorage.features.storage.repository;

import com.resourcestorage.features.storage.models.FileAssetBase64;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;

import java.util.Optional;
import java.util.UUID;

public interface FileAssetBase64Repository extends JpaRepository<FileAssetBase64, UUID> {

    @Query(
            "select d.base64 from FileAssetBase64 d where d.assetId = :assetId and d.sizeCode ="
                + " :sizeCode")
    Optional<String> base64(UUID assetId, String sizeCode);
}
