package com.resourcestorage.features.storage.repository;

import com.resourcestorage.features.storage.models.FileAssetData;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;

import java.util.Optional;
import java.util.UUID;

public interface FileAssetDataRepository extends JpaRepository<FileAssetData, UUID> {

    @Query("select a.base64Data from FileAssetData a where a.id = :id")
    Optional<String> mainBytes(UUID id);

    @Query("select a.smallBase64Data from FileAssetData a where a.id = :id")
    Optional<String> smallBytes(UUID id);

    @Query("select a.originalBase64Data from FileAssetData a where a.id = :id")
    Optional<String> originalBytes(UUID id);
}
