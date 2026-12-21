package com.shadowtools.features.catalog.repository;

import com.shadowtools.features.catalog.models.ToolContentSection;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.Optional;
import java.util.UUID;

public interface ToolContentSectionRepository extends JpaRepository<ToolContentSection, UUID> {
    List<ToolContentSection> findByToolIdAndIsDeletedFalseOrderBySortOrderAsc(UUID toolId);
    Optional<ToolContentSection> findByToolIdAndSectionKeyAndIsDeletedFalse(UUID toolId, String sectionKey);
    /** Any row for the key, soft-deleted or not (the unique constraint covers deleted rows too). */
    Optional<ToolContentSection> findByToolIdAndSectionKey(UUID toolId, String sectionKey);
}
