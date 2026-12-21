package com.shadowtools.features.catalog.repository;

import com.shadowtools.features.catalog.models.ToolFaq;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.UUID;

/** Loads FAQ entries in display order for a tool. */
public interface ToolFaqRepository extends JpaRepository<ToolFaq, UUID> {
    List<ToolFaq> findByToolIdAndIsDeletedFalseOrderBySortOrderAsc(UUID toolId);
}
