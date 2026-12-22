package com.shadowtools.features.masterdata.repository;

import com.shadowtools.features.masterdata.models.ToolCatalog;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.JpaSpecificationExecutor;
import org.springframework.data.jpa.repository.Query;
import org.springframework.stereotype.Repository;

/** Queries catalogs by identity, slug and display order. */
@Repository
public interface ToolCatalogRepository
        extends JpaRepository<ToolCatalog, UUID>,
                JpaSpecificationExecutor<ToolCatalog> {
    Optional<ToolCatalog> findByCode(String code);

    Optional<ToolCatalog> findBySlugAndIsDeletedFalse(String slug);

    Optional<ToolCatalog> findByIdAndIsDeletedFalse(UUID id);

    List<ToolCatalog> findByIsDeletedFalseOrderBySortOrderAsc();

    List<ToolCatalog> findByParentIdAndIsDeletedFalseOrderBySortOrderAsc(UUID parentId);

    @Query(
            "select c from ToolCatalog c where c.isDeleted = false and (c.level is null or"
                    + " c.level = 0) order by c.sortOrder asc")
    List<ToolCatalog> findTopLevelForAdmin();

    @Query(
            "select c from ToolCatalog c where c.isDeleted = false and (c.level is null or"
                    + " c.level = 0) and c.status <> com.shadowtools.enums.CatalogStatus.DISABLED"
                    + " order by c.sortOrder asc")
    List<ToolCatalog> findTopLevelPublic();
}
