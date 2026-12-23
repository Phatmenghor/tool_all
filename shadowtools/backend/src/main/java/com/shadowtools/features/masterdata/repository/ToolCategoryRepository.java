package com.shadowtools.features.masterdata.repository;

import com.shadowtools.features.masterdata.models.ToolCategory;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.JpaSpecificationExecutor;
import org.springframework.data.jpa.repository.Query;
import org.springframework.stereotype.Repository;

/** Queries categories by identity, slug and display order. */
@Repository
public interface ToolCategoryRepository
        extends JpaRepository<ToolCategory, UUID>,
                JpaSpecificationExecutor<ToolCategory> {
    Optional<ToolCategory> findByCode(String code);

    Optional<ToolCategory> findBySlugAndIsDeletedFalse(String slug);

    Optional<ToolCategory> findByIdAndIsDeletedFalse(UUID id);

    List<ToolCategory> findByIsDeletedFalseOrderBySortOrderAsc();

    List<ToolCategory> findByParentIdAndIsDeletedFalseOrderBySortOrderAsc(UUID parentId);

    @Query(
            "select c from ToolCategory c where c.isDeleted = false and (c.level is null or"
                    + " c.level = 0) order by c.sortOrder asc")
    List<ToolCategory> findTopLevelForAdmin();

    @Query(
            "select c from ToolCategory c where c.isDeleted = false and (c.level is null or"
                    + " c.level = 0) and c.status <> com.shadowtools.enums.CategoryStatus.DISABLED"
                    + " order by c.sortOrder asc")
    List<ToolCategory> findTopLevelPublic();
}
