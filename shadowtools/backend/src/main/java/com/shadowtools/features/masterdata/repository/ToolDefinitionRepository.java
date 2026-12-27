package com.shadowtools.features.masterdata.repository;

import com.shadowtools.enums.ToolStatus;
import com.shadowtools.features.masterdata.models.ToolDefinition;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.domain.Specification;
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

/** Queries the category and updates tool usage statistics. */
@Repository
public interface ToolDefinitionRepository
        extends JpaRepository<ToolDefinition, UUID>, JpaSpecificationExecutor<ToolDefinition> {

    @Override
    @EntityGraph(attributePaths = {"category", "subcategory", "group", "presetOf"})
    Page<ToolDefinition> findAll(Specification<ToolDefinition> spec, Pageable pageable);

    Optional<ToolDefinition> findByCode(String code);

    @EntityGraph(attributePaths = {"category", "subcategory", "group", "presetOf"})
    Optional<ToolDefinition> findByIdAndIsDeletedFalse(UUID id);

    /** Returns slug matches in the repository's category order. */
    @EntityGraph(attributePaths = {"category", "subcategory", "group", "presetOf"})
    @Query(
            "select t from ToolDefinition t where t.slug = :slug and t.isDeleted = false order by"
                    + " t.sortOrder")
    List<ToolDefinition> findBySlug(@Param("slug") String slug);

    /** Slug matches that are active, enabled, not archived and in an enabled category. */
    @EntityGraph(attributePaths = {"category", "subcategory", "group", "presetOf"})
    @Query(
            "select t from ToolDefinition t where t.slug = :slug and t.isDeleted = false and"
                    + " t.active = true and t.enabled = true and coalesce(t.archived, false) ="
                    + " false and t.category.status <> com.shadowtools.enums.CategoryStatus.DISABLED"
                    + " order by t.sortOrder")
    List<ToolDefinition> findRunnableBySlug(@Param("slug") String slug);

    @EntityGraph(attributePaths = {"category", "subcategory", "group", "presetOf"})
    List<ToolDefinition> findByIdInAndIsDeletedFalse(Collection<UUID> ids);

    /** Returns active tools matching a set of related slugs. */
    @EntityGraph(attributePaths = {"category", "subcategory", "group", "presetOf"})
    List<ToolDefinition> findBySlugInAndIsDeletedFalseAndActiveTrue(            Collection<String> slugs);

    /** Counts active tools grouped by status without loading entity bodies. */
    @Query(
            "select t.status, count(t) from ToolDefinition t where t.isDeleted = false and"
                    + " t.active = true group by t.status")
    List<Object[]> countActiveByStatus();

    /** Returns the active category rows used by listings and reporting. */
    @EntityGraph(attributePaths = {"category", "subcategory", "group", "presetOf"})
    @Query(
            "select t from ToolDefinition t where t.isDeleted = false and t.active = true order by"
                    + " t.sortOrder")
    List<ToolDefinition> findAllActive();

    /** Changes whenever a tool is added, removed or edited; cheap enough to ask on every request. */
    @Query("select count(t), max(t.createdAt), max(t.updatedAt) from ToolDefinition t")
    List<Object[]> changeStamp();

    @EntityGraph(attributePaths = {"category", "subcategory", "group", "presetOf"})
    @Query(
            "select t from ToolDefinition t where t.isDeleted = false and t.active = true and"
                + " t.enabled = true and t.published = true and t.archived = false and t.status in"
                + " :usable order by t.useCount desc, t.sortOrder asc")
    List<ToolDefinition> findPopular(
            @Param("usable") Collection<ToolStatus> usable,
            Pageable pageable);

    @EntityGraph(attributePaths = {"category", "subcategory", "group", "presetOf"})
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

    /** Every tool (deleted ones too) whose category, subcategory or group is among the ids. */
    @Query(
            "select t from ToolDefinition t where t.category.id in :ids or t.subcategory.id in :ids"
                    + " or t.group.id in :ids")
    List<ToolDefinition> findPlacedIn(@Param("ids") Collection<UUID> ids);

    long countByCategoryIdAndIsDeletedFalse(UUID categoryId);

    long countBySubcategoryIdAndIsDeletedFalse(UUID subcategoryId);

    long countByGroupIdAndIsDeletedFalse(UUID groupId);

    /** Aggregates tool counts for each category. */
    @Query(
            "select t.category.id, count(t), sum(case when t.status in :usable and t.active = true"
                + " and t.enabled = true and t.published = true and t.archived = false then 1 else"
                + " 0 end) from ToolDefinition t where t.isDeleted = false group by t.category.id")
    List<Object[]> countsByCategory(
            @Param("usable") Collection<ToolStatus> usable);
}
