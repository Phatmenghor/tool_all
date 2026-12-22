package com.shadowtools.features.masterdata.repository;

import com.shadowtools.features.masterdata.models.FavoriteTool;
import org.springframework.data.jpa.repository.EntityGraph;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

import java.util.List;
import java.util.Optional;
import java.util.UUID;

/** Persists a user's saved tools. */
@Repository
public interface FavoriteToolRepository extends JpaRepository<FavoriteTool, UUID> {
    @EntityGraph(attributePaths = {"tool", "tool.category"})
    List<FavoriteTool> findByUserIdOrderByCreatedAtDesc(UUID userId);

    Optional<FavoriteTool> findByUserIdAndToolId(UUID userId, UUID toolId);

    boolean existsByUserIdAndToolId(UUID userId, UUID toolId);
}
