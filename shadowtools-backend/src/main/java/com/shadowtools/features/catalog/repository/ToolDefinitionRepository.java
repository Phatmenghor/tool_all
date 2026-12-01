package com.shadowtools.features.catalog.repository;

import com.shadowtools.features.catalog.models.ToolDefinition;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.EntityGraph;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.JpaSpecificationExecutor;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;

import java.util.Collection;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

@Repository
public interface ToolDefinitionRepository extends JpaRepository<ToolDefinition, UUID>, JpaSpecificationExecutor<ToolDefinition> {

    Optional<ToolDefinition> findByCode(String code);

    @EntityGraph(attributePaths = {"category", "presetOf"})
    Optional<ToolDefinition> findByIdAndIsDeletedFalse(UUID id);

    @EntityGraph(attributePaths = {"category", "presetOf"})
    @Query("select t from ToolDefinition t where t.slug = :slug and t.isDeleted = false order by t.sortOrder")
    List<ToolDefinition> findBySlug(@Param("slug") String slug);

    @EntityGraph(attributePaths = {"category", "presetOf"})
    List<ToolDefinition> findByIdInAndIsDeletedFalse(Collection<UUID> ids);

    @EntityGraph(attributePaths = {"category", "presetOf"})
    @Query("select t from ToolDefinition t where t.isDeleted = false and t.active = true order by t.sortOrder")
    List<ToolDefinition> findAllActive();

    @EntityGraph(attributePaths = {"category", "presetOf"})
    @Query("select t from ToolDefinition t where t.isDeleted = false and t.active = true and t.enabled = true and t.published = true and t.archived = false and t.status in :usable order by t.useCount desc, t.sortOrder asc")
    List<ToolDefinition> findPopular(@Param("usable") Collection<com.shadowtools.enums.catalog.ToolStatus> usable, Pageable pageable);

    @EntityGraph(attributePaths = {"category", "presetOf"})
    @Query("select t from ToolDefinition t where t.isDeleted = false and t.active = true and t.enabled = true and t.published = true and t.archived = false and t.status in :usable order by t.createdAt desc, t.sortOrder desc")
    List<ToolDefinition> findRecent(@Param("usable") Collection<com.shadowtools.enums.catalog.ToolStatus> usable, Pageable pageable);

    @EntityGraph(attributePaths = {"category", "presetOf"})
    @Query("select t from ToolDefinition t where t.isDeleted = false and t.active = true and t.enabled = true and t.published = true and t.archived = false and t.featured = true and t.status in :usable order by t.sortOrder")
    List<ToolDefinition> findFeatured(@Param("usable") Collection<com.shadowtools.enums.catalog.ToolStatus> usable, Pageable pageable);

    @Modifying(flushAutomatically = true, clearAutomatically = true)
    @Query("update ToolDefinition t set t.useCount = t.useCount + 1 where t.slug = :slug")
    int incrementUse(@Param("slug") String slug);

    long countByCategoryIdAndIsDeletedFalse(UUID categoryId);

    @Query("select t.category.id, count(t), sum(case when t.status in :usable and t.active = true and t.enabled = true and t.published = true and t.archived = false then 1 else 0 end) from ToolDefinition t where t.isDeleted = false group by t.category.id")
    List<Object[]> countsByCategory(@Param("usable") Collection<com.shadowtools.enums.catalog.ToolStatus> usable);
}
