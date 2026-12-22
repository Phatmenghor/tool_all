package com.shadowtools.features.masterdata.repository;

import com.shadowtools.enums.ToolStatus;
import com.shadowtools.features.masterdata.models.ToolDefinition;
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

/** Queries the catalog and updates tool usage statistics. */
@Repository
public interface ToolDefinitionRepository
        extends JpaRepository<ToolDefinition, UUID>, JpaSpecificationExecutor<ToolDefinition> {

    Optional<ToolDefinition> findByCode(String code);

    @EntityGraph(attributePaths = {"catalog", "presetOf"})
    Optional<ToolDefinition> findByIdAndIsDeletedFalse(UUID id);

    /** Returns slug matches in the repository's catalog order. */
    @EntityGraph(attributePaths = {"catalog", "presetOf"})
    @Query(
            "select t from ToolDefinition t where t.slug = :slug and t.isDeleted = false order by"
                    + " t.sortOrder")
    List<ToolDefinition> findBySlug(@Param("slug") String slug);

    /** Slug matches that are active, enabled, not archived and in an enabled catalog. */
    @EntityGraph(attributePaths = {"catalog", "presetOf"})
    @Query(
            "select t from ToolDefinition t where t.slug = :slug and t.isDeleted = false and"
                    + " t.active = true and t.enabled = true and coalesce(t.archived, false) ="
                    + " false and t.catalog.status <> com.shadowtools.enums.CatalogStatus.DISABLED"
                    + " order by t.sortOrder")
    List<ToolDefinition> findRunnableBySlug(@Param("slug") String slug);

    @EntityGraph(attributePaths = {"catalog", "presetOf"})
    List<ToolDefinition> findByIdInAndIsDeletedFalse(Collection<UUID> ids);

    /** Returns active tools in a catalog matching a set of related slugs. */
    @EntityGraph(attributePaths = {"catalog", "presetOf"})
    List<ToolDefinition> findByCatalogIdAndSlugInAndIsDeletedFalseAndActiveTrue(
            UUID catalogId, Collection<String> slugs);

    /** Counts active tools grouped by status without loading entity bodies. */
    @Query(
            "select t.status, count(t) from ToolDefinition t where t.isDeleted = false and"
                    + " t.active = true group by t.status")
    List<Object[]> countActiveByStatus();

    /** Returns the active catalog rows used by listings and reporting. */
    @EntityGraph(attributePaths = {"catalog", "presetOf"})
    @Query(
            "select t from ToolDefinition t where t.isDeleted = false and t.active = true order by"
                    + " t.sortOrder")
    List<ToolDefinition> findAllActive();

    @EntityGraph(attributePaths = {"catalog", "presetOf"})
    @Query(
            "select t from ToolDefinition t where t.isDeleted = false and t.active = true and"
                + " t.enabled = true and t.published = true and t.archived = false and t.status in"
                + " :usable order by t.useCount desc, t.sortOrder asc")
    List<ToolDefinition> findPopular(
            @Param("usable") Collection<ToolStatus> usable,
            Pageable pageable);

    @EntityGraph(attributePaths = {"catalog", "presetOf"})
    @Query(
            "select t from ToolDefinition t where t.isDeleted = false and t.active = true and"
                + " t.enabled = true and t.published = true and t.archived = false and t.status in"
                + " :usable order by t.createdAt desc, t.sortOrder desc")
    List<ToolDefinition> findRecent(
            @Param("usable") Collection<ToolStatus> usable,
            Pageable pageable);

    /** Increments the persisted usage count for a tool slug. */
    @Modifying(flushAutomatically = true, clearAutomatically = true)
    @Query("update ToolDefinition t set t.useCount = t.useCount + 1 where t.slug = :slug")
    int incrementUse(@Param("slug") String slug);

    long countByCatalogIdAndIsDeletedFalse(UUID catalogId);

    /** Aggregates tool counts for each catalog. */
    @Query(
            "select t.catalog.id, count(t), sum(case when t.status in :usable and t.active = true"
                + " and t.enabled = true and t.published = true and t.archived = false then 1 else"
                + " 0 end) from ToolDefinition t where t.isDeleted = false group by t.catalog.id")
    List<Object[]> countsByCatalog(
            @Param("usable") Collection<ToolStatus> usable);
}
