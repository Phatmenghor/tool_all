package com.shadowtools.features.catalog.masterdata.repository;

import com.shadowtools.enums.ToolStatus;
import com.shadowtools.features.catalog.masterdata.dto.ToolCountRow;
import com.shadowtools.features.catalog.masterdata.models.ToolDefinition;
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
        extends JpaRepository<ToolDefinition, UUID>,
                JpaSpecificationExecutor<ToolDefinition>,
                ToolListRepository {

    @Override
    @EntityGraph(attributePaths = {"category", "subcategory", "presetOf"})
    Page<ToolDefinition> findAll(Specification<ToolDefinition> spec, Pageable pageable);

    Optional<ToolDefinition> findByCode(String code);

    @EntityGraph(attributePaths = {"category", "subcategory", "presetOf"})
    Optional<ToolDefinition> findByIdAndIsDeletedFalse(UUID id);

    /** Returns slug matches in the repository's category order. */
    @EntityGraph(attributePaths = {"category", "subcategory", "presetOf"})
    @Query(
            "select t from ToolDefinition t where t.slug = :slug and t.isDeleted = false order by"
                    + " t.sortOrder")
    List<ToolDefinition> findBySlug(@Param("slug") String slug);

    /** Returns active tools matching a set of related slugs. */
    @EntityGraph(attributePaths = {"category", "subcategory", "presetOf"})
    List<ToolDefinition> findBySlugInAndIsDeletedFalseAndActiveTrue(            Collection<String> slugs);

    /** Counts active tools grouped by status without loading entity bodies. */
    @Query(
            "select t.status, count(t) from ToolDefinition t where t.isDeleted = false and"
                    + " t.active = true group by t.status")
    List<Object[]> countActiveByStatus();

    /** Returns the active category rows used by listings and reporting. */
    @EntityGraph(attributePaths = {"category", "subcategory", "presetOf"})
    @Query(
            "select t from ToolDefinition t where t.isDeleted = false and t.active = true order by"
                    + " t.sortOrder")
    List<ToolDefinition> findAllActive();

    /** Active tools reduced to what category counting reads. */
    @Query(
            "select new com.shadowtools.features.catalog.masterdata.dto.ToolCountRow(t.id, c.id, s.id,"
                + " c.status, s.status, t.enabled, t.published, t.archived, t.status, t.strategy,"
                + " t.engineCode, t.slug, p.id, p.strategy, p.engineCode, p.slug) from ToolDefinition t"
                + " join t.category c join t.subcategory s left join t.presetOf p where t.isDeleted ="
                + " false and t.active = true")
    List<ToolCountRow> findActiveCountRows();

    /**
     * Changes whenever a tool or an extra placement is added, removed or edited; cheap enough to ask
     * on every request. One row per table, each starting with its name; row order is not fixed.
     */
    @Query(
            "select 'tools', count(t), max(t.createdAt), max(t.updatedAt) from ToolDefinition t"
                    + " union all"
                    + " select 'links', count(l), max(l.createdAt), max(l.updatedAt) from"
                    + " ToolCategoryLink l")
    List<Object[]> changeStamp();

    @EntityGraph(attributePaths = {"category", "subcategory", "presetOf"})
    @Query(
            "select t from ToolDefinition t where t.isDeleted = false and t.active = true and"
                + " t.enabled = true and t.published = true and t.archived = false and t.status in"
                + " :usable order by t.useCount desc, t.sortOrder asc")
    List<ToolDefinition> findPopular(
            @Param("usable") Collection<ToolStatus> usable,
            Pageable pageable);

    /** Increments the persisted usage count for a tool slug. */
    @Modifying(flushAutomatically = true, clearAutomatically = true)
    @Query("update ToolDefinition t set t.useCount = t.useCount + 1 where t.slug = :slug")
    int incrementUse(@Param("slug") String slug);

    long countByCategoryIdAndIsDeletedFalse(UUID categoryId);

    long countBySubcategoryIdAndIsDeletedFalse(UUID subcategoryId);

}
