package com.shadowtools.features.content.repository;

import com.shadowtools.features.content.models.FaqItem;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.UUID;

public interface FaqRepository extends JpaRepository<FaqItem, UUID> {
    List<FaqItem> findByPageKeyAndActiveTrueAndIsDeletedFalseOrderBySortOrderAsc(String pageKey);
}
