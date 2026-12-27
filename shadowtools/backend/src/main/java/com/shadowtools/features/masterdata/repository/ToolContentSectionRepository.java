package com.shadowtools.features.masterdata.repository;

import com.shadowtools.features.masterdata.models.ToolContentSection;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.Optional;
import java.util.UUID;

/** Queries localized guide sections and stable section keys. */
public interface ToolContentSectionRepository extends JpaRepository<ToolContentSection, UUID> {
    List<ToolContentSection> findByToolIdAndIsDeletedFalseOrderBySortOrderAsc(UUID toolId);

    List<ToolContentSection> findByToolIdAndIsDeletedFalseAndVisibleTrueOrderBySortOrderAsc(
            UUID toolId);

    Optional<ToolContentSection> findByIdAndToolIdAndIsDeletedFalse(UUID id, UUID toolId);

    List<ToolContentSection> findByToolId(UUID toolId);

    Optional<ToolContentSection> findByToolIdAndSectionKeyAndIsDeletedFalse(
            UUID toolId, String sectionKey);

    /** Any row for the key, soft-deleted or not (the unique constraint covers deleted rows too). */
    Optional<ToolContentSection> findByToolIdAndSectionKey(UUID toolId, String sectionKey);
}
