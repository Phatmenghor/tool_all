package com.shadowtools.features.catalog.masterdata.repository;

import com.shadowtools.features.catalog.masterdata.dto.ToolLinkRow;
import com.shadowtools.features.catalog.masterdata.models.ToolCategoryLink;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.springframework.data.jpa.repository.EntityGraph;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

/** Queries the extra placements of tools. */
@Repository
public interface ToolCategoryLinkRepository extends JpaRepository<ToolCategoryLink, UUID> {

    /** Live placements as ids only, so counting never loads the linked tools. */
    @org.springframework.data.jpa.repository.Query(
            "select new com.shadowtools.features.catalog.masterdata.dto.ToolLinkRow(l.tool.id,"
                    + " l.category.id) from ToolCategoryLink l where l.isDeleted = false")
    List<ToolLinkRow> findActiveLinkRows();

    @EntityGraph(attributePaths = {"category"})
    List<ToolCategoryLink> findByToolIdAndIsDeletedFalse(UUID toolId);

    Optional<ToolCategoryLink> findByToolIdAndCategoryIdAndIsDeletedFalse(UUID toolId, UUID categoryId);

    Optional<ToolCategoryLink> findByToolIdAndCategoryId(UUID toolId, UUID categoryId);

    long countByCategoryIdAndIsDeletedFalse(UUID categoryId);

    @org.springframework.data.jpa.repository.Query(
            "select count(l), max(l.createdAt), max(l.updatedAt) from ToolCategoryLink l")
    List<Object[]> changeStamp();
}
