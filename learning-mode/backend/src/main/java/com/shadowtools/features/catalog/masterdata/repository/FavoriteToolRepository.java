package com.shadowtools.features.catalog.masterdata.repository;

import com.shadowtools.features.catalog.masterdata.models.FavoriteTool;
import org.springframework.data.jpa.repository.EntityGraph;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.stereotype.Repository;

import java.util.List;
import java.util.Optional;
import java.util.UUID;

/** Persists a user's saved tools. */
@Repository
public interface FavoriteToolRepository extends JpaRepository<FavoriteTool, UUID> {
    @EntityGraph(attributePaths = {"tool", "tool.category", "tool.subcategory", "tool.presetOf"})
    @Query("select f from FavoriteTool f join f.tool t where f.userId = :userId"
            + " and f.isDeleted = false and t.isDeleted = false"
            + " order by f.createdAt desc")
    List<FavoriteTool> findVisibleFavorites(UUID userId);

    Optional<FavoriteTool> findByUserIdAndToolId(UUID userId, UUID toolId);
}
