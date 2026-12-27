package com.shadowtools.features.masterdata.repository;

import com.shadowtools.features.masterdata.models.ToolCategoryLink;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.springframework.data.jpa.repository.EntityGraph;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

/** Queries the extra placements of tools. */
@Repository
public interface ToolCategoryLinkRepository extends JpaRepository<ToolCategoryLink, UUID> {

    @EntityGraph(attributePaths = {"tool", "category"})
    List<ToolCategoryLink> findByIsDeletedFalse();

    @EntityGraph(attributePaths = {"category"})
    List<ToolCategoryLink> findByToolIdAndIsDeletedFalse(UUID toolId);

    Optional<ToolCategoryLink> findByToolIdAndCategoryIdAndIsDeletedFalse(UUID toolId, UUID categoryId);

    Optional<ToolCategoryLink> findByToolIdAndCategoryId(UUID toolId, UUID categoryId);

    long countByCategoryIdAndIsDeletedFalse(UUID categoryId);

    List<ToolCategoryLink> findByCategoryIdAndIsDeletedFalse(UUID categoryId);

    @org.springframework.data.jpa.repository.Query(
            "select count(l), max(l.createdAt), max(l.updatedAt) from ToolCategoryLink l")
    List<Object[]> changeStamp();
}
