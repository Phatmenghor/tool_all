package com.shadowtools.features.catalog.repository;

import com.shadowtools.features.catalog.models.ToolCategory;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

import java.util.List;
import java.util.Optional;
import java.util.UUID;

/** Queries categories by identity, slug and display order. */
@Repository
public interface ToolCategoryRepository
        extends JpaRepository<ToolCategory, UUID>,
                org.springframework.data.jpa.repository.JpaSpecificationExecutor<ToolCategory> {
    Optional<ToolCategory> findByCode(String code);

    Optional<ToolCategory> findBySlugAndIsDeletedFalse(String slug);

    Optional<ToolCategory> findByIdAndIsDeletedFalse(UUID id);

    List<ToolCategory> findByIsDeletedFalseOrderBySortOrderAsc();
}
