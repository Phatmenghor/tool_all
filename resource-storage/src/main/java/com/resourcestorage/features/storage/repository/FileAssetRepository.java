package com.resourcestorage.features.storage.repository;

import com.resourcestorage.features.storage.models.FileAsset;

import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.Optional;
import java.util.UUID;

public interface FileAssetRepository extends JpaRepository<FileAsset, UUID> {

    Optional<FileAsset> findByPathAndIsDeletedFalse(String path);

    Optional<FileAsset> findByIdAndProjectAndIsDeletedFalse(UUID id, String project);

    List<FileAsset> findAllByProjectAndIsDeletedFalseOrderByPath(String project);
}
