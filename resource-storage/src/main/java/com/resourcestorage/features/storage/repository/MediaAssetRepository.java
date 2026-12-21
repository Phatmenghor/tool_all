package com.resourcestorage.features.storage.repository;

import com.resourcestorage.features.storage.models.MediaAsset;

import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.Optional;
import java.util.UUID;

public interface MediaAssetRepository extends JpaRepository<MediaAsset, UUID> {

    Optional<MediaAsset> findByPathAndIsDeletedFalse(String path);

    Optional<MediaAsset> findByIdAndProjectAndIsDeletedFalse(UUID id, String project);

    List<MediaAsset> findAllByProjectAndIsDeletedFalseOrderByPath(String project);
}
