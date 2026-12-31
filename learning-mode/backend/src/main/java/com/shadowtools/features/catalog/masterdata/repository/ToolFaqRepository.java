package com.shadowtools.features.catalog.masterdata.repository;

import com.shadowtools.features.catalog.masterdata.models.ToolFaq;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.Optional;
import java.util.UUID;

/** Loads FAQ entries in display order for a tool. */
public interface ToolFaqRepository extends JpaRepository<ToolFaq, UUID> {
    List<ToolFaq> findByToolIdAndIsDeletedFalseOrderBySortOrderAsc(UUID toolId);

    List<ToolFaq> findByToolIdAndIsDeletedFalseAndActiveTrueOrderBySortOrderAsc(UUID toolId);

    Optional<ToolFaq> findByIdAndToolIdAndIsDeletedFalse(UUID id, UUID toolId);
}
